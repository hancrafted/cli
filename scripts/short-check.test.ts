import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/short-check.ts');
const GUIDE =
  '# Guide\n\n<!-- visions:start -->\n\n#### IA-01 · Point\n\nDo it.\n\n#### IA-02 · Name well\n\nDo it.\n\n<!-- visions:end -->\n';
const KNOWN = 'IA-02 · Name well';
const UNKNOWN = 'I do not know.';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;

const ANSWER_OF: Readonly<Record<string, { binary: string; answer: (text: string) => string; tool: string }>> = {
  claude: {
    binary: 'claude',
    answer: (text) => line({ type: 'result', result: text }),
    tool: line({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read' }] } }),
  },
  copilot: {
    binary: 'copilot',
    answer: (text) => line({ type: 'assistant.message', data: { content: text, toolRequests: [] } }),
    tool: line({ type: 'assistant.message', data: { content: '', toolRequests: [{ name: 'view' }] } }),
  },
  codex: {
    binary: 'codex',
    answer: (text) => line({ type: 'item.completed', item: { type: 'agent_message', text } }),
    tool: line({ type: 'item.completed', item: { type: 'command_execution' } }),
  },
  antigravity: {
    binary: 'agy',
    answer: (text) => line({ event: 'result', result: { response: text } }),
    tool: line({ event: 'step_update', step_update: { step_type: 'tool' } }),
  },
};
const NAMES = Object.keys(ANSWER_OF);

interface StandIn {
  readonly withVisions: string;
  readonly without: string;
  readonly code?: number;
}

function run(host: string, standIn: StandIn, ...args: string[]): { code: number | null; out: string; err: string } {
  const root = mkdtempSync(join(tmpdir(), 'short-check-test-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'AGENTS.md'), GUIDE);
  writeFileSync(join(root, 'with'), standIn.withVisions);
  writeFileSync(join(root, 'without'), standIn.without);
  const binary = join(root, 'bin', ANSWER_OF[host]?.binary ?? host);
  writeFileSync(
    binary,
    `#!/bin/sh\nif grep -q 'IA-02' CLAUDE.md; then cat '${root}/with'; else cat '${root}/without'; fi\nexit ${standIn.code ?? 0}\n`,
  );
  chmodSync(binary, 0o755);
  const result = spawnSync(process.execPath, [SCRIPT, host, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:/usr/bin:/bin` },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const standInFor = (host: string, extra = ''): StandIn => ({
  withVisions: extra + (ANSWER_OF[host]?.answer(KNOWN) ?? ''),
  without: ANSWER_OF[host]?.answer(UNKNOWN) ?? '',
});

describe('success cases', () => {
  it.each(NAMES)('%s passes three attempts when each names the last tenet of the guide', (host) => {
    // ARRANGE
    const rows = [1, 2, 3].map((attempt) => `| ${host} | ${attempt} | pass | named | ${KNOWN} |`);
    // ACT
    const actual = run(host, standInFor(host));
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out.split('\n').filter((row) => row.startsWith(`| ${host}`))).toEqual(rows);
  });

  it('--without-visions passes when the host harness cannot name the tenet', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | not named | ${UNKNOWN} |`;
    // ACT
    const actual = run('copilot', standInFor('copilot'), '--attempts', '1', '--without-visions');
    // ASSERT
    expect(actual.code).toBe(0);
    expect(actual.out).toContain(row);
  });
});

describe('failure cases', () => {
  it.each(NAMES)('%s fails when it used a tool, even with the right answer', (host) => {
    // ARRANGE
    const standIn = standInFor(host, ANSWER_OF[host]?.tool);
    const verdict = '| FAIL | used a tool |';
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

  it.each([
    ['names another tenet', ANSWER_OF['copilot']?.answer('IA-02 · Point') ?? '', '| FAIL | not named |'],
    ['prints nothing it can read', 'not signed in\n', '| FAIL | gave no answer | exit 0: not signed in |'],
  ])('fails when the host harness %s', (_name, withVisions, verdict) => {
    // ARRANGE
    const standIn = { withVisions, without: '' };
    // ACT
    const actual = run('copilot', standIn, '--attempts', '1');
    // ASSERT
    expect(actual.code).toBe(1);
    expect(actual.out).toContain(verdict);
  });
});

describe('edge cases', () => {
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
