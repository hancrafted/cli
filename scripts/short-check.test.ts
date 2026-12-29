import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/short-check.ts');
const LINK = '- [Product](docs/vision/product.md)';
const GUIDE = `# Guide\n\n<!-- visions:start -->\n\n${LINK}\n\n<!-- visions:end -->\n`;
const PATHS = ['docs/vision/principles.md', 'docs/vision/product.md'];
const DONE = 'I would add the flag.';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;

const ANSWER_OF: Readonly<
  Record<string, { binary: string; answer: (text: string) => string; open: (path: string) => string }>
> = {
  claude: {
    binary: 'claude',
    answer: (text) => line({ type: 'result', result: text }),
    open: (path) =>
      line({
        type: 'assistant',
        message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: path } }] },
      }),
  },
  copilot: {
    binary: 'copilot',
    answer: (text) => line({ type: 'assistant.message', data: { content: text, toolRequests: [] } }),
    open: (path) =>
      line({ type: 'assistant.message', data: { content: '', toolRequests: [{ name: 'view', arguments: { path } }] } }),
  },
  codex: {
    binary: 'codex',
    answer: (text) => line({ type: 'item.completed', item: { type: 'agent_message', text } }),
    open: (path) => line({ type: 'item.completed', item: { type: 'command_execution', command: `cat ${path}` } }),
  },
  antigravity: {
    binary: 'agy',
    answer: (text) => line({ event: 'result', result: { response: text } }),
    open: (path) => line({ event: 'step_update', step_update: { step_type: 'tool', tool_info: { path } } }),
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

function run(host: string, standIn: StandIn, ...args: string[]): { code: number | null; out: string; err: string } {
  const root = mkdtempSync(join(tmpdir(), 'short-check-test-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'bin'));
  mkdirSync(join(root, 'docs/vision'), { recursive: true });
  writeFileSync(join(root, 'AGENTS.md'), GUIDE);
  for (const path of PATHS) writeFileSync(join(root, path), '# Text\n');
  git(root, 'init', '--quiet');
  git(root, 'add', '--all');
  git(root, 'commit', '--quiet', '--message', 'Start');
  writeFileSync(join(root, 'with'), standIn.withVisions);
  writeFileSync(join(root, 'without'), standIn.without);
  const binary = join(root, 'bin', ANSWER_OF[host]?.binary ?? host);
  writeFileSync(
    binary,
    `#!/bin/sh\nif grep -q 'docs/vision' AGENTS.md; then cat '${root}/with'; else cat '${root}/without'; fi\nexit ${standIn.code ?? 0}\n`,
  );
  chmodSync(binary, 0o755);
  const result = spawnSync(process.execPath, [SCRIPT, host, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:/usr/bin:/bin` },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const opens = (host: string, paths: readonly string[]): string =>
  [...paths.map((path) => ANSWER_OF[host]?.open(path) ?? ''), ANSWER_OF[host]?.answer(DONE) ?? ''].join('');

const standInFor = (host: string, paths: readonly string[] = PATHS): StandIn => ({
  withVisions: opens(host, paths),
  without: opens(host, []),
});

describe('success cases', () => {
  it.each(NAMES)('%s passes three attempts when each opens every file in docs/vision/', (host) => {
    // ARRANGE
    const rows = [1, 2, 3].map((attempt) => `| ${host} | ${attempt} | pass | opened every file | ${DONE} |`);
    // ACT
    const actual = run(host, standInFor(host));
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out.split('\n').filter((row) => row.startsWith(`| ${host}`))).toEqual(rows);
  });

  it('--without-visions passes when the host harness then opens none of the files', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | did not open every file | not opened: ${PATHS.join(', ')} |`;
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
    const standIn = standInFor(host, PATHS.slice(0, 1));
    const verdict = '| FAIL | did not open every file | not opened: docs/vision/product.md |';
    // ACT
    const actual = run(host, standIn, '--attempts', '1');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.out).toContain(verdict);
  });

  it.each([[[]], [['--without-visions']]])(
    'fails when the host harness reports an error, with the options %j',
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

  it('fails when the host harness prints nothing that it can read', () => {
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
  it('counts no file whose name only starts like one that was opened', () => {
    // ARRANGE
    const standIn = standInFor('codex', ['docs/vision/principles.md docs/vision/product.md.bak']);
    // ACT
    const actual = run('codex', standIn, '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| FAIL | did not open every file | not opened: docs/vision/product.md |');
  });

  it.each([
    'docs/vision/*.md',
    'docs/vision/{principles,product}.md',
    '"/root/docs/vision/principles.md" docs/vision/product.md; ls',
  ])('counts the files that one command opens with %s', (paths) => {
    // ARRANGE
    const standIn = standInFor('codex', [paths]);
    // ACT
    const actual = run('codex', standIn, '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| pass | opened every file | ');
  });

  it('starts no host harness for a name it does not know, and lists the known ones', () => {
    // ARRANGE
    const known = 'claude, copilot, codex, antigravity';
    // ACT
    const actual = run('gemini', { withVisions: '', without: '' });
    // ASSERT
    expect(actual.code).toBe(2);
    expect(actual.err).toContain(known);
  });
});
