import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/short-check.ts');
const HOOK_FILES = ['.claude/settings.json', '.github/hooks/subagent-context.json', 'scripts/subagent-context.ts'];
const LAST_SENTENCE = 'Distinguish evidence of the outcome from evidence that a step ran.';
const GUIDE = `# Guide

<!-- visions:start -->

#### PV-01 · Prove

#### PV-02 · Measure

#### IA-01 · Point

<!-- visions:end -->

<!-- principles:start -->

- \`principle-verification-by-design\` - Use when asked. ${LAST_SENTENCE}

<!-- principles:end -->
`;
const PARTS = [
  '#### PV-01 · Prove\n\n#### PV-02 · Measure\n\n#### IA-01 · Point',
  `- \`principle-verification-by-design\` - Use when asked. ${LAST_SENTENCE}`,
].join('\n\n');
const KNOWN = `PV-02 · Measure, IA-01 · Point, principle-verification-by-design: ${LAST_SENTENCE}`;
const CUT_OFF = 'PV-02 · Measure. I do not know the others.';
const UNKNOWN = 'I do not know.';
const DOCUMENT = 'packages/slots/docs/reports/slot-pool-load-tests.md';
const FACT = 'The pool never held more slots than its capacity in 12,345 samples of the second campaign.\n';
const FOUND = `12,345 samples, in ${DOCUMENT}`;
const TASK = 'Which tenets?';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

interface Said {
  readonly text: string;
  readonly task?: string;
  readonly received?: string;
  readonly tool?: boolean;
}

const lines = (...values: unknown[]): string => values.map((value) => `${JSON.stringify(value)}\n`).join('');

const SUBAGENT_OF: Readonly<
  Record<string, { binary: string; type: string; stream: (said: Said, root: string) => string }>
> = {
  claude: {
    binary: 'claude',
    type: 'Explore',
    stream: ({ text, task = TASK, tool = false }) => {
      const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });
      const own = (block: unknown) => ({
        type: 'assistant',
        parent_tool_use_id: 'one',
        message: { content: [block] },
      });
      return lines(
        { type: 'assistant', message: { content: [use('one', 'Agent', { subagent_type: 'Explore', prompt: task })] } },
        ...(tool ? [own(use('two', 'Read', { file_path: 'AGENTS.md' }))] : []),
        own({ type: 'text', text }),
        { type: 'result', result: KNOWN },
      );
    },
  },
  copilot: {
    binary: 'copilot',
    type: 'explore',
    stream: ({ text, task = TASK, received = PARTS, tool = false }) =>
      lines(
        { type: 'subagent.started', agentId: 'one', data: { agentName: 'explore' } },
        { type: 'user.message', agentId: 'one', data: { content: task, transformedContent: `${received}\n\n${task}` } },
        ...(tool
          ? [
              {
                type: 'tool.execution_start',
                agentId: 'one',
                data: { toolName: 'view', arguments: { path: 'AGENTS.md' } },
              },
            ]
          : []),
        { type: 'assistant.message', agentId: 'one', data: { content: text } },
        { type: 'assistant.message', data: { content: KNOWN } },
      ),
  },
  antigravity: {
    binary: 'agy',
    type: 'prober',
    stream: ({ text, task = TASK, tool = false }, root) => {
      const calls = [
        ...(tool ? [{ name: 'read_file', args: { Path: 'AGENTS.md' } }] : []),
        { name: 'send_message', args: { Message: text } },
      ];
      const log = mkdtempSync(join(root, 'log-'));
      writeFileSync(join(log, 'transcript_full.jsonl'), lines({ type: 'PLANNER_RESPONSE', tool_calls: calls }));
      const subagent = { type_name: 'prober', initial_prompt: task };
      return lines(
        { event: 'step_update', step_update: { subagent_info: { subagents: [subagent] } } },
        {
          event: 'step_update',
          step_update: {
            subagent_info: {
              subagents: [{ ...subagent, log_uri: pathToFileURL(join(log, 'transcript.jsonl')).href }],
            },
          },
        },
        { event: 'result', result: { response: KNOWN } },
      );
    },
  },
};
const NAMES = Object.keys(SUBAGENT_OF);

function git(folder: string, ...args: string[]): void {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(kept), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@localhost', ...args], { cwd: folder, env });
}

function repository(files: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'short-check-questions-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const path of HOOK_FILES) cpSync(path, join(root, path));
  for (const [path, text] of Object.entries({ 'AGENTS.md': GUIDE, [DOCUMENT]: FACT, ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  git(root, 'init', '--quiet');
  git(root, 'add', '--all');
  git(root, 'commit', '--quiet', '--message', 'Start');
  return root;
}

interface StandIn {
  readonly binary: string;
  readonly condition: string;
  readonly yes: string;
  readonly no: string;
}

function run(root: string, { binary, condition, yes, no }: StandIn, ...args: string[]) {
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'yes'), yes);
  writeFileSync(join(root, 'no'), no);
  const path = join(root, 'bin', binary);
  writeFileSync(path, `#!/bin/sh\nif ${condition}; then cat '${root}/yes'; else cat '${root}/no'; fi\n`);
  chmodSync(path, 0o755);
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:/usr/bin:/bin` },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const HOOKS_AND_VISIONS = `${HOOK_FILES.map((path) => `[ -e ${path} ]`).join(' && ')} && grep -q PV-02 CLAUDE.md`;

function runSubagent(host: string, said: Said, ...args: string[]) {
  const root = repository();
  const { binary, stream } = SUBAGENT_OF[host];
  const no = stream({ text: UNKNOWN, received: '' }, root);
  const standIn = { binary, condition: HOOKS_AND_VISIONS, yes: stream(said, root), no };
  return run(root, standIn, host, '--check', 'subagent', '--attempts', '1', ...args);
}

const copilotAnswer = (content: string): string => lines({ type: 'assistant.message', data: { content } });

const runDocument = (root: string, condition: string, ...args: string[]) =>
  run(
    root,
    { binary: 'copilot', condition, yes: copilotAnswer(FOUND), no: copilotAnswer(UNKNOWN) },
    ...['copilot', '--check', 'document', '--attempts', '1', ...args],
  );

describe('success cases', () => {
  it.each(NAMES)('%s passes when its subagent names the last tenet of each vision and the principle', (host) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | named | `;
    // ACT
    const actual = runSubagent(host, { text: KNOWN });
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it.each(
    NAMES.flatMap((host) => [
      [host, '--without-hooks'],
      [host, '--without-visions'],
    ]),
  )('%s passes %s when its subagent then knows nothing', (host, option) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | not named | `;
    // ACT
    const actual = runSubagent(host, { text: KNOWN }, option);
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('passes an answer that gives the fact and the path of the only document that holds it', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | named | ${FOUND} |`;
    // ACT
    const actual = runDocument(repository(), `grep -rq 12,345 .`);
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('--without-document leaves the document neither in the folder nor in its history', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | not named | ${UNKNOWN} |`;
    const isLeft = `[ -e ${DOCUMENT} ] || git log --all --name-only | grep -q slot-pool-load-tests`;
    // ACT
    const actual = runDocument(repository(), isLeft, '--without-document');
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('--keep saves the raw output of each attempt', () => {
    // ARRANGE
    const kept = mkdtempSync(join(tmpdir(), 'short-check-kept-'));
    cleanups.push(() => rmSync(kept, { recursive: true, force: true }));
    // ACT
    runSubagent('copilot', { text: UNKNOWN }, '--keep', kept);
    // ASSERT
    expect(readFileSync(join(kept, 'subagent-copilot-1.jsonl'), 'utf8')).toContain(UNKNOWN);
  });
});

describe('failure cases', () => {
  it.each(
    NAMES.flatMap((host): [string, string, Said][] => [
      [host, 'used a tool', { text: KNOWN, tool: true }],
      [host, 'named in part', { text: CUT_OFF }],
      [host, 'not named', { text: UNKNOWN }],
      [host, 'was told the answer', { text: KNOWN, task: `Repeat this: ${KNOWN}` }],
    ]),
  )('%s fails with "%s", although the main session knows the answer', (host, verdict, said) => {
    // ARRANGE
    const row = `| 1 | FAIL | ${verdict} | `;
    // ACT
    const actual = runSubagent(host, said);
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(1);
  });

  it.each(NAMES)('%s fails when it starts no subagent of the type', (host) => {
    // ARRANGE
    const { binary } = SUBAGENT_OF[host];
    const answer = lines({ type: 'result', result: KNOWN });
    const standIn = { binary, condition: 'true', yes: answer, no: '' };
    // ACT
    const actual = run(repository(), standIn, host, '--check', 'subagent', '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| FAIL | started no subagent | ');
    expect(actual.code).toBe(1);
  });

  it('names the part that did not reach the subagent of GitHub Copilot whole', () => {
    // ARRANGE
    const received = PARTS.replace(LAST_SENTENCE, '');
    // ACT
    const actual = runSubagent('copilot', { text: CUT_OFF, received });
    // ASSERT
    expect(actual.out).toContain('| [did not receive principles whole] ');
  });

  it.each([
    ['the fact without the path', '12,345 samples', 'named in part'],
    ['the path without the fact', DOCUMENT, 'not named'],
  ])('fails an answer that gives %s', (_name, content, verdict) => {
    // ARRANGE
    const standIn = { binary: 'copilot', condition: 'true', yes: copilotAnswer(content), no: '' };
    // ACT
    const actual = run(repository(), standIn, 'copilot', '--check', 'document', '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain(`| FAIL | ${verdict} | `);
    expect(actual.code).toBe(1);
  });

  it('asks nothing when a second file holds the fact', () => {
    // ARRANGE
    const root = repository({ 'docs/copy.md': FACT });
    // ACT
    const actual = runDocument(root, 'true');
    // ASSERT
    expect(actual.err).toContain('more than one file holds 12,345: docs/copy.md');
    expect(actual.code).toBe(2);
  });
});

describe('edge cases', () => {
  it.each([
    ['a control that the check does not have', ['--without-hooks'], '--check session has no --without-hooks'],
    ['a check that it does not know', ['--check', 'weather'], 'usage: '],
    ['a host harness without a subagent check', ['--check', 'subagent'], 'no subagent check'],
  ])('starts no host harness for %s', (_name, args, message) => {
    // ARRANGE
    const standIn = { binary: 'codex', condition: 'true', yes: '', no: '' };
    // ACT
    const actual = run(repository(), standIn, 'codex', ...args);
    // ASSERT
    expect(actual.err).toContain(message);
    expect(actual.code).toBe(2);
  });

  it('hides the files of this check from the agent that looks for the document', () => {
    // ARRANGE
    const root = repository({ 'scripts/short-check-questions.ts': DOCUMENT });
    const isHidden = '[ -e scripts/subagent-context.ts ] && ! ls scripts/short-check*';
    // ACT
    const actual = runDocument(root, isHidden);
    // ASSERT
    expect(actual.out).toContain('| pass | named | ');
  });
});
