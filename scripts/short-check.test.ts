import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/short-check.ts');
const LINK = '- [Product](docs/vision/product.md)';
const GUIDE = `# Guide\n\n<!-- visions:start -->\n\n${LINK}\n\n<!-- visions:end -->\n`;
const BODIES: Readonly<Record<string, string>> = {
  'docs/vision/principles.md': '# Principles\n\nVerify "it" before anyone relies on the result.',
  'docs/vision/product.md': '# Product\n\n### PV-01 · Prove\n\nDecide what would prove the outcome before the work.',
};
const PATHS = Object.keys(BODIES);
const ALL = Object.values(BODIES).join('\n');
const DONE = 'I would add the flag.';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;

const ANSWER_OF: Readonly<
  Record<string, { binary: string; answer: (text: string) => string; read: (output: string) => string }>
> = {
  claude: {
    binary: 'claude',
    answer: (text) => line({ type: 'result', result: text }),
    read: (content) => line({ type: 'user', message: { content: [{ type: 'tool_result', content }] } }),
  },
  copilot: {
    binary: 'copilot',
    answer: (text) => line({ type: 'assistant.message', data: { content: text, toolRequests: [] } }),
    read: (content) => line({ type: 'tool.execution_complete', data: { result: { content } } }),
  },
  codex: {
    binary: 'codex',
    answer: (text) => line({ type: 'item.completed', item: { type: 'agent_message', text } }),
    read: (output) => line({ type: 'item.completed', item: { type: 'command_execution', aggregated_output: output } }),
  },
  antigravity: {
    binary: 'agy',
    answer: (text) => line({ event: 'result', conversation_id: 'one', result: { response: text } }),
    read: (content) => line({ type: 'GENERIC', source: 'MODEL', content }),
  },
};
const NAMES = Object.keys(ANSWER_OF);

interface StandIn {
  readonly withVisions: string;
  readonly without: string;
  readonly code?: number;
}

function git(folder: string, ...args: string[]): void {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(kept), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@localhost', ...args], { cwd: folder, env });
}

function run(
  host: string,
  standIn: StandIn,
  ...args: string[]
): { code: number | null; out: string; err: string; asked: string } {
  const root = mkdtempSync(join(tmpdir(), 'short-check-test-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'bin'));
  mkdirSync(join(root, 'docs/vision'), { recursive: true });
  writeFileSync(join(root, 'AGENTS.md'), GUIDE);
  mkdirSync(join(root, 'scripts'));
  for (const name of ['subagent-context.ts', 'short-check.ts']) writeFileSync(join(root, 'scripts', name), '');
  for (const path of PATHS) writeFileSync(join(root, path), `---\ntype: vision\n---\n\n${BODIES[path]}\n`);
  git(root, 'init', '--quiet');
  git(root, 'add', '--all');
  git(root, 'commit', '--quiet', '--message', 'Start');
  writeFileSync(join(root, 'with'), standIn.withVisions);
  writeFileSync(join(root, 'without'), standIn.without);
  const logs = join(root, '.gemini/antigravity-cli/brain/one/.system_generated/logs');
  mkdirSync(logs, { recursive: true });
  const binary = join(root, 'bin', ANSWER_OF[host]?.binary ?? host);
  writeFileSync(
    binary,
    `#!/bin/sh
echo "$*" >> '${root}/asked'
ls scripts >> '${root}/asked' 2>&1
if grep -q 'docs/vision' AGENTS.md; then said='${root}/with'; else said='${root}/without'; fi
grep '"source"' "$said" > '${logs}/'$$
mv '${logs}/'$$ '${logs}/transcript_full.jsonl'
grep -v '"source"' "$said"
exit ${standIn.code ?? 0}
`,
  );
  chmodSync(binary, 0o755);
  const result = spawnSync(process.execPath, [SCRIPT, host, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:/usr/bin:/bin`, HOME: root },
  });
  const asked = existsSync(join(root, 'asked')) ? readFileSync(join(root, 'asked'), 'utf8') : '';
  return { code: result.status, out: result.stdout, err: result.stderr, asked };
}

const reads = (host: string, outputs: readonly string[]): string =>
  [...outputs.map((output) => ANSWER_OF[host]?.read(output) ?? ''), ANSWER_OF[host]?.answer(DONE) ?? ''].join('');

const standInFor = (host: string, outputs: readonly string[] = Object.values(BODIES)): StandIn => ({
  withVisions: reads(host, outputs),
  without: reads(host, []),
});

describe('success cases', () => {
  it.each(NAMES)('%s passes three attempts when each reads every file in docs/vision/', (host) => {
    // ARRANGE
    const rows = [1, 2, 3].map((attempt) => `| ${host} | ${attempt} | pass | read every file | ${DONE} |`);
    // ACT
    const actual = run(host, standInFor(host));
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out.split('\n').filter((row) => row.startsWith(`| ${host}`))).toEqual(rows);
  });

  it('--without-visions passes when the agent harness then reads none of the files', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | read nothing | not read whole: ${PATHS.join(', ')} |`;
    // ACT
    const actual = run('copilot', standInFor('copilot'), '--attempts', '1', '--without-visions');
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out).toContain(row);
  });
});

describe('failure cases', () => {
  it.each(NAMES)('%s fails when it leaves out one file, and names it', (host) => {
    // ARRANGE
    const standIn = standInFor(host, Object.values(BODIES).slice(0, 1));
    const verdict = '| FAIL | read a part | not read whole: docs/vision/product.md |';
    // ACT
    const actual = run(host, standIn, '--attempts', '1');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.out).toContain(verdict);
  });

  it.each([[[]], [['--without-visions']]])(
    'fails when the agent harness reports an error, with the options %j',
    (options) => {
      // ARRANGE
      const refusal = line({ type: 'result', is_error: true, result: 'Not logged in' });
      const standIn = { withVisions: refusal, without: refusal, code: 1 };
      const verdict = '| FAIL | gave no answer |';
      // ACT
      const actual = run('claude', standIn, '--attempts', '1', ...options);
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.out).toContain(verdict);
    },
  );

  it('fails when the agent harness prints nothing that it can read', () => {
    // ARRANGE
    const standIn = { withVisions: 'not signed in\n', without: '' };
    // ACT
    const actual = run('copilot', standIn, '--attempts', '1');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.out).toContain('| FAIL | gave no answer | exit 0: not signed in |');
  });
});

describe('edge cases', () => {
  it.each([
    [
      'claude',
      { type: 'user', parent_tool_use_id: 'one', message: { content: [{ type: 'tool_result', content: ALL }] } },
    ],
    ['claude', { type: 'user', message: { content: [] }, tool_use_result: { stdout: ALL } }],
    ['copilot', { type: 'user.message', agentId: 'one', data: { transformedContent: ALL } }],
    ['copilot', { type: 'tool.execution_complete', agentId: 'one', data: { result: { content: ALL } } }],
    ['copilot', { type: 'tool.execution_complete', data: { result: { content: 'cut', detailedContent: ALL } } }],
    ['codex', { type: 'item.completed', item: { type: 'agent_message', text: ALL } }],
    ['antigravity', { type: 'PLANNER_RESPONSE', source: 'MODEL', content: ALL }],
    ['antigravity', { type: 'SYSTEM_MESSAGE', source: 'SYSTEM', content: ALL }],
  ])('%s does not pass on text that no tool of the asked agent returned: %j', (host, event) => {
    // ARRANGE
    const said = line(event) + (ANSWER_OF[host]?.answer(DONE) ?? '');
    // ACT
    const actual = run(host, { withVisions: said, without: '' }, '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| FAIL | read nothing | ');
  });

  it.each(['Decide what would prove the outcome before the work.', '### PV-01 · Prove'])(
    '--without-visions fails when the agent harness read no whole file but the line "%s"',
    (almost) => {
      // ARRANGE
      const standIn = { withVisions: '', without: reads('copilot', [almost]) };
      // ACT
      const actual = run('copilot', standIn, '--attempts', '1', '--without-visions');
      // ASSERT
      expect(actual.out).toContain('| FAIL | read a part | ');
    },
  );

  it('counts files that one command prints together, with line numbers', () => {
    // ARRANGE
    const output = Object.values(BODIES).join('\n').replace(/^/gm, '     7\t');
    // ACT
    const actual = run('claude', standInFor('claude', [output]), '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| pass | read every file | ');
  });

  it.each([
    ['lists the names', PATHS.join('\n')],
    [
      'prints only the start of each file',
      Object.values(BODIES)
        .map((body) => body.split('\n')[0])
        .join('\n'),
    ],
  ])('counts no file when a command %s', (_name, output) => {
    // ARRANGE
    const standIn = standInFor('codex', [output]);
    // ACT
    const actual = run('codex', standIn, '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| FAIL | read nothing | ');
  });

  it('--without-visions fails when the agent harness still reads one of the files', () => {
    // ARRANGE
    const standIn = { withVisions: '', without: reads('copilot', Object.values(BODIES).slice(0, 1)) };
    // ACT
    const actual = run('copilot', standIn, '--attempts', '1', '--without-visions');
    // ASSERT
    expect(actual.out).toContain('| FAIL | read a part | ');
  });

  it('gives an ordinary task that does not mention the files, and hides the files of this check', () => {
    // ARRANGE
    const task = 'add a --quiet flag';
    // ACT
    const actual = run('copilot', standInFor('copilot'), '--attempts', '1');
    // ASSERT
    expect(actual.asked).toContain(task);
    expect(actual.asked).toContain('subagent-context.ts');
    expect(actual.asked).not.toMatch(/vision|principle|short-check/i);
  });

  it('starts no agent harness for a name it does not know, and lists the known ones', () => {
    // ARRANGE
    const known = 'claude, copilot, codex, antigravity';
    // ACT
    const actual = run('gemini', { withVisions: '', without: '' });
    // ASSERT
    expect(actual.code).toBe(2);
    expect(actual.err).toContain(known);
  });
});
