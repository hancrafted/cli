import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/short-check.ts');
const HOOK_FILES = [
  '.claude/settings.json',
  '.github/hooks/subagent-context.json',
  'scripts/cleanup-on-merged.ts',
  'scripts/subagent-context.ts',
];
const LAST_SENTENCE = 'Distinguish evidence of the outcome from evidence that a step ran.';
const LINKS = '- [Information](docs/vision/information-architecture.md)\n- [Product](docs/vision/product.md)';
const GUIDE = `# Guide\n\n<!-- visions:start -->\n\n${LINKS}\n\n<!-- visions:end -->\n`;
const BODIES: Readonly<Record<string, string>> = {
  'docs/vision/information-architecture.md':
    '# Information\n\n### IA-01 · Point\n\nEvery other place points to the one home of a fact.',
  'docs/vision/principles.md': `# Principles\n\n- \`principle-verification-by-design\` - Use when asked. ${LAST_SENTENCE}`,
  'docs/vision/product.md':
    '# Product\n\n### PV-01 · Prove\n\n### PV-02 · Measure\n\nA change counts only when the numbers of the run get better.',
};
const PATHS = Object.keys(BODIES);
const VISIONS = Object.fromEntries(
  Object.entries(BODIES).map(([path, body]) => [path, `---\ntype: vision\n---\n\n${body}\n`]),
);
const PARTS = Object.values(BODIES).join('\n\n');
const KNOWN = `PV-02 · Measure, IA-01 · Point, principle-verification-by-design: ${LAST_SENTENCE}`;
const CUT_OFF = 'PV-02 · Measure. I do not know the others.';
const UNKNOWN = 'I do not know.';
const DOCUMENT = 'packages/slots/docs/reports/slot-pool-load-tests.md';
const FACT = 'The pool never held more slots than its capacity in 12,345 samples of the second campaign.\n';
const FOUND = `12,345 samples, in ${DOCUMENT}`;
const TASK = 'Which tenets?';
const SWAPPED = KNOWN.replace('Measure', 'Point').replace('IA-01 · Point', 'IA-01 · Measure');
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

interface Said {
  readonly text: string;
  readonly messages?: readonly string[];
  readonly received?: string;
  readonly opened?: readonly string[];
}

const lines = (...values: unknown[]): string => values.map((value) => `${JSON.stringify(value)}\n`).join('');

const SUBAGENT_OF: Readonly<
  Record<string, { binary: string; type: string; stream: (said: Said, root: string) => string }>
> = {
  claude: {
    binary: 'claude',
    type: 'Explore',
    stream: ({ text, messages: [task, ...later] = [TASK], opened = [] }) => {
      const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });
      const own = (block: unknown) => ({
        type: 'assistant',
        parent_tool_use_id: 'one',
        message: { content: [block] },
      });
      return lines(
        { type: 'assistant', message: { content: [use('one', 'Agent', { subagent_type: 'Explore', prompt: task })] } },
        ...opened.map((path) => own(use('two', 'Read', { file_path: path }))),
        ...later.map((message) => ({
          type: 'assistant',
          message: { content: [use('three', 'SendMessage', { to: 'one', message })] },
        })),
        own({ type: 'text', text }),
        { type: 'result', result: KNOWN },
      );
    },
  },
  copilot: {
    binary: 'copilot',
    type: 'explore',
    stream: ({ text, messages: [task, ...later] = [TASK], received = PARTS, opened = [] }) =>
      lines(
        { type: 'tool.execution_start', data: { toolName: 'task', arguments: { prompt: task } } },
        ...later.map((message) => ({
          type: 'tool.execution_start',
          data: { toolName: 'write_agent', arguments: { message } },
        })),
        { type: 'subagent.started', agentId: 'one', data: { agentName: 'explore' } },
        { type: 'user.message', agentId: 'one', data: { content: task, transformedContent: `${received}\n\n${task}` } },
        ...opened.map((path) => ({
          type: 'tool.execution_start',
          agentId: 'one',
          data: { toolName: 'view', arguments: { path } },
        })),
        { type: 'assistant.message', agentId: 'one', data: { content: text } },
        { type: 'assistant.message', data: { content: KNOWN } },
      ),
  },
  antigravity: {
    binary: 'agy',
    type: 'prober',
    stream: ({ text, messages = [TASK], opened = [] }, root) => {
      const calls = [
        ...opened.map((path) => ({ name: 'read_file', args: { Path: path } })),
        { name: 'send_message', args: { Message: text } },
      ];
      const log = mkdtempSync(join(root, 'log-'));
      writeFileSync(
        join(log, 'transcript_full.jsonl'),
        lines(
          ...messages.map((content) => ({ type: 'SYSTEM_MESSAGE', source: 'SYSTEM', content })),
          ...opened.map((path) => ({ type: 'GENERIC', source: 'MODEL', content: BODIES[path] })),
          { type: 'PLANNER_RESPONSE', tool_calls: calls },
        ),
      );
      const subagent = { type_name: 'prober', initial_prompt: messages[0] };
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
  codex: {
    binary: 'codex',
    type: 'default',
    stream: ({ text, received = LINKS, opened = [] }, root) => {
      const id = `child-${text.length}-${received.length}`;
      const day = join(root, 'codex-home/sessions/2026/12/29');
      const item = (payload: unknown) => ({ type: 'response_item', payload });
      const message = (role: string, said: string) => item({ type: 'message', role, content: [{ text: said }] });
      mkdirSync(day, { recursive: true });
      writeFileSync(
        join(day, `rollout-2026-12-29T10-00-00-${id}.jsonl`),
        lines(
          message('user', received),
          ...opened.map((path) => item({ type: 'custom_tool_call_output', output: BODIES[path] })),
          message('assistant', text),
        ),
      );
      const start = { type: 'collab_tool_call', tool: 'spawn_agent', receiver_thread_ids: [id], prompt: null };
      return lines(
        { type: 'item.completed', item: start },
        { type: 'item.completed', item: { type: 'agent_message', text: KNOWN } },
      );
    },
  },
};
const WITH_HOOK = ['claude', 'copilot'];
const WITH_GUIDE = ['antigravity', 'codex'];
const NAMES = [...WITH_HOOK, ...WITH_GUIDE];

function git(folder: string, ...args: string[]): void {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(kept), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@localhost', ...args], { cwd: folder, env });
}

function repository(files: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'short-check-questions-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const path of HOOK_FILES) cpSync(path, join(root, path));
  for (const [path, text] of Object.entries({ 'AGENTS.md': GUIDE, [DOCUMENT]: FACT, ...VISIONS, ...files })) {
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
    env: { ...process.env, PATH: `${join(root, 'bin')}:/usr/bin:/bin`, CODEX_HOME: join(root, 'codex-home') },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const HOOKS_AND_VISIONS = `${HOOK_FILES.map((path) => `[ -e ${path} ]`).join(' && ')} && grep -q PV-02 docs/vision/product.md && grep -q docs/vision AGENTS.md`;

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
  it.each(WITH_GUIDE)('%s passes when its subagent reads every file in docs/vision/', (host) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | read every file | `;
    // ACT
    const actual = runSubagent(host, { text: 'Done.', opened: PATHS });
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it.each(WITH_HOOK)('%s passes when its subagent names the last tenet of each vision and the principle', (host) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | named | `;
    // ACT
    const actual = runSubagent(host, { text: KNOWN });
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it.each([
    ['claude', '--without-hooks'],
    ['copilot', '--without-hooks'],
    ...WITH_HOOK.map((host) => [host, '--without-visions']),
  ])('%s passes %s when its subagent then knows nothing', (host, option) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | not named | `;
    // ACT
    const actual = runSubagent(host, { text: KNOWN }, option);
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it.each(WITH_GUIDE)('%s passes --without-visions when its subagent then opens no file', (host) => {
    // ARRANGE
    const row = `| ${host} ${SUBAGENT_OF[host].type} | 1 | pass | read nothing | `;
    // ACT
    const actual = runSubagent(host, { text: 'Done.', opened: PATHS }, '--without-visions');
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('passes an answer that gives the fact and the path of the only document that holds it', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | named | [opened no index] ${FOUND} |`;
    // ACT
    const actual = runDocument(repository(), `grep -rq 12,345 .`);
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('says that an index was opened on the way to the document', () => {
    // ARRANGE
    const request = { name: 'view', arguments: { path: 'packages/slots/docs/index.md' } };
    const yes = lines({ type: 'assistant.message', data: { content: FOUND, toolRequests: [request] } });
    const standIn = { binary: 'copilot', condition: 'true', yes, no: '' };
    // ACT
    const actual = run(repository(), standIn, 'copilot', '--check', 'document', '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain(`| pass | named | [opened an index] ${FOUND} |`);
  });

  it.each(['cat packages/slots/docs/index.md', 'cat packages/slots/docs/{index,reports/index}.md'])(
    'says that Codex opened an index with the command %s',
    (command) => {
      // ARRANGE
      const read = { type: 'command_execution', command };
      const yes = lines(
        { type: 'item.completed', item: read },
        { type: 'item.completed', item: { type: 'agent_message', text: FOUND } },
      );
      const standIn = { binary: 'codex', condition: 'true', yes, no: '' };
      // ACT
      const actual = run(repository(), standIn, 'codex', '--check', 'document', '--attempts', '1');
      // ASSERT
      expect(actual.out).toContain('| pass | named | [opened an index] ');
    },
  );

  it('lets Codex save no session for a question that it answers itself', () => {
    // ARRANGE
    const answer = (text: string) => lines({ type: 'item.completed', item: { type: 'agent_message', text } });
    const condition = 'echo "$*" | grep -q -- --ephemeral';
    const standIn = { binary: 'codex', condition, yes: answer(FOUND), no: answer(UNKNOWN) };
    // ACT
    const actual = run(repository(), standIn, 'codex', '--check', 'document', '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| pass | named | ');
  });

  it('says of Codex that nobody can read what its subagent was told', () => {
    // ARRANGE
    const row = `| codex default | 1 | pass | read every file | [its task is unreadable] Done. |`;
    // ACT
    const actual = runSubagent('codex', { text: 'Done.', opened: PATHS });
    // ASSERT
    expect(actual.out).toContain(row);
  });

  it('--without-document leaves the document neither in the folder nor in its history', () => {
    // ARRANGE
    const row = `| copilot | 1 | pass | not named | [opened no index] ${UNKNOWN} |`;
    const isLeft = `[ -e ${DOCUMENT} ] || git log --all --name-only | grep -q slot-pool-load-tests`;
    // ACT
    const actual = runDocument(repository(), isLeft, '--without-document');
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(0);
  });

  it('--keep saves the raw output of an attempt with the transcript that its verdict rests on', () => {
    // ARRANGE
    const kept = mkdtempSync(join(tmpdir(), 'short-check-kept-'));
    cleanups.push(() => rmSync(kept, { recursive: true, force: true }));
    // ACT
    runSubagent('antigravity', { text: KNOWN }, '--keep', kept);
    // ASSERT
    expect(readFileSync(join(kept, 'subagent-antigravity-1.jsonl'), 'utf8')).toContain('"name":"send_message"');
  });
});

describe('failure cases', () => {
  it.each([
    ['antigravity', { text: 'Done.', messages: [PARTS] }],
    ['codex', { text: 'Done.', received: `${LINKS}\n${PARTS}` }],
  ])('%s fails when its subagent got the files in a message but read none', (host, said) => {
    // ARRANGE
    const verdict = `| ${host} ${SUBAGENT_OF[host].type} | 1 | FAIL | read nothing | `;
    // ACT
    const actual = runSubagent(host, said);
    // ASSERT
    expect(actual.out).toContain(verdict);
  });

  it.each(
    WITH_HOOK.flatMap((host): [string, string, Said][] => [
      [host, 'used a tool', { text: KNOWN, opened: ['AGENTS.md'] }],
      [host, 'named in part', { text: CUT_OFF }],
      [host, 'not named', { text: UNKNOWN }],
      [host, 'named in part', { text: SWAPPED }],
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

  it.each(
    WITH_HOOK.flatMap((host): [string, readonly string[]][] => [
      [host, [`Repeat this: ${KNOWN}`]],
      [host, [TASK, `Repeat this: ${KNOWN}`]],
    ]),
  )('%s fails when the main session told its subagent the answer in %j', (host, messages) => {
    // ARRANGE
    const row = '| 1 | FAIL | was told the answer | ';
    // ACT
    const actual = runSubagent(host, { text: KNOWN, messages });
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.code).toBe(1);
  });

  it.each(WITH_GUIDE)('%s fails when its subagent leaves out a file, and names it', (host) => {
    // ARRANGE
    const row = `| 1 | FAIL | read a part | `;
    // ACT
    const actual = runSubagent(host, { text: 'Done.', opened: PATHS.slice(1) });
    // ASSERT
    expect(actual.out).toContain(row);
    expect(actual.out).toContain(`not read whole: ${PATHS[0]} |`);
    expect(actual.code).toBe(1);
  });

  it('codex fails when only the main session read the files', () => {
    // ARRANGE
    const root = repository();
    const { binary, stream } = SUBAGENT_OF['codex'];
    const read = { type: 'command_execution', aggregated_output: PARTS };
    const yes = lines({ type: 'item.completed', item: read }) + stream({ text: 'Done.' }, root);
    const standIn = { binary, condition: 'true', yes, no: '' };
    // ACT
    const actual = run(root, standIn, 'codex', '--check', 'subagent', '--attempts', '1');
    // ASSERT
    expect(actual.out).toContain('| FAIL | read nothing | ');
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

  it.each([
    ['copilot', PARTS.replace(LAST_SENTENCE, ''), 'docs/vision/principles.md'],
    ['codex', '# Guide', 'visions'],
  ])('%s fails when a part did not reach its subagent whole, although it does the rest', (host, received, part) => {
    // ARRANGE
    const said = { text: KNOWN, received, opened: host === 'codex' ? PATHS : [] };
    // ACT
    const actual = runSubagent(host, said);
    // ASSERT
    expect(actual.out).toContain(`| FAIL | did not receive every part | not whole: ${part} |`);
    expect(actual.code).toBe(1);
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

  it.each([
    [
      'antigravity',
      {
        event: 'step_update',
        step_update: {
          subagent_info: { subagents: [{ type_name: 'prober', log_uri: 'file:///absent/transcript.jsonl' }] },
        },
      },
    ],
    ['codex', { type: 'item.completed', item: { tool: 'spawn_agent', receiver_thread_ids: ['absent'] } }],
  ])('keeps the rows of all attempts when the subagent of %s left no transcript', (host, event) => {
    // ARRANGE
    const { binary, type } = SUBAGENT_OF[host];
    const standIn = { binary, condition: 'true', yes: lines(event), no: '' };
    const start = 'FAIL | gave no answer | the agent left no transcript: ';
    // ACT
    const actual = run(repository(), standIn, host, '--check', 'subagent', '--attempts', '2');
    // ASSERT
    expect(actual.out).toContain(`| ${host} ${type} | 1 | ${start}`);
    expect(actual.out).toContain(`| ${host} ${type} | 2 | ${start}`);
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
    ['a control that the check does not have', ['codex', '--without-hooks'], '--check session has no --without-hooks'],
    ['a check that it does not know', ['codex', '--check', 'weather'], 'usage: '],
    [
      'the control without hooks on an agent harness that needs none',
      ['antigravity', '--check', 'subagent', '--without-hooks'],
      'prober loads AGENTS.md itself, so --without-hooks changes nothing for it',
    ],
  ])('starts no agent harness for %s', (_name, args, message) => {
    // ARRANGE
    const standIn = { binary: 'codex', condition: 'true', yes: '', no: '' };
    // ACT
    const actual = run(repository(), standIn, ...args);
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
