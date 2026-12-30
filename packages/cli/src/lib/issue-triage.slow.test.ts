import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const SECURITY = '/usr/bin/security';

const KEYCHAIN = 'Library/Keychains/login.keychain-db';

const TOKEN = 'made-up-token';

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 120_000;

const entry = join(sourceTreeRoot(), 'packages/cli/src/main.ts');

const choice = (value: string, reason: string, quote = 'broken link') => ({ value, reason, quote });

const answer = (reason: string, quote?: string) => ({
  fields: { type: [choice('bug', reason, quote)] },
});

const printed = (...lines: readonly unknown[]): string =>
  lines.map((line) => `printf '%s\\n' '${JSON.stringify(line)}'`).join('\n');

const events = (content: unknown): string =>
  printed({ type: 'assistant.message', data: { content: JSON.stringify(content) } }, { type: 'result', exitCode: 0 });

const claudeResult = (content: unknown, isError: boolean): string =>
  printed({ type: 'result', is_error: isError, result: JSON.stringify(content) });

const STAND_IN = `#!/bin/bash
case "$2" in
*ASK-FOR-ANOTHER-CODE*) ${events(answer('r'))}
  exit 2 ;;
*ASK-TO-WAIT*) echo $$ > "$TMPDIR/../waiting"
  sleep 60 ;;
*ASK-FOR-A-FALSE-QUOTE*) ${events(answer('r', 'it crashes'))} ;;
*"# Triage"*)
  if [ "$COPILOT_GITHUB_TOKEN" = "${TOKEN}" ]; then
${events(answer('stand-in token'))}
  else
${events(answer('another token'))}
  fi
  echo planted > planted.txt ;;
esac
`;

const CLAUDE_STAND_IN = `#!/bin/bash
case "$2" in
-*) echo "error: unknown option" >&2
  exit 1 ;;
*ASK-FOR-AN-ERROR*) ${claudeResult(answer('r'), true)} ;;
*"# Triage"*) ${claudeResult(answer('stand-in Claude'), false)} ;;
esac
`;

const CONFIG = `tracker: { kind: github, repository: octocat/tools }
waiting: needs-triage
states:
  needs-triage: { label: needs-triage, meaning: waits, moves: {} }
fields:
  type:
    meaning: the kind of change
    choose: one
    values:
      bug: { meaning: a broken promise, example: a dead link passes }
parts:
  labels: { fields: [type], step: 1 }
writes: { comment: true, labels: true, close: true, description: false }
`;

const ticket = (number: number, body: string) => ({
  number,
  title: 'The check accepts a broken link',
  body,
  labels: [{ name: 'needs-triage' }],
  state: 'OPEN',
  author: { login: 'octocat' },
  updatedAt: '2026-12-01T00:00:00Z',
  comments: [],
});

const TICKETS = [
  ticket(12, 'plain'),
  ticket(13, 'ASK-FOR-A-FALSE-QUOTE'),
  ticket(14, 'ASK-FOR-ANOTHER-CODE'),
  ticket(15, 'ASK-FOR-AN-ERROR'),
  ticket(16, 'x'.repeat(890_000)),
  ticket(17, 'x'.repeat(1_100_000)),
  ticket(18, 'ASK-TO-WAIT'),
];

const scoreCase = (number: number) => ({
  id: `case-0${number}`,
  ticket: {
    id: String(number),
    title: 'The check accepts a broken link',
    body: 'plain',
    labels: ['needs-triage'],
    open: true,
    author: 'maintainer',
    updatedAt: '',
    comments: [],
  },
  expected: { type: { must: ['bug'], may: ['bug'] } },
  source: { url: `https://github.com/octocat/tools/issues/${number}`, commits: ['abc1234'] },
});

const cleanups: (() => unknown)[] = [];

let project = '';

let home = '';

const environment = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|EVALS_|GH_|GITHUB_)/.test(name))),
  HOME: home,
  XDG_CONFIG_HOME: join(home, '.config'),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'a',
  GIT_AUTHOR_EMAIL: 'a@a.invalid',
  GIT_COMMITTER_NAME: 'a',
  GIT_COMMITTER_EMAIL: 'a@a.invalid',
  EVALS_COPILOT_BIN: './stand-in.sh',
  EVALS_CLAUDE_BIN: './stand-in-claude.sh',
});

const git = (...args: string[]): string => execFileSync('git', args, { cwd: project, env: environment() }).toString();

function put(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function fakeKeychain(): void {
  const security = (...args: string[]) => execFileSync(SECURITY, args, { env: environment(), stdio: 'ignore' });
  const file = join(home, KEYCHAIN);
  mkdirSync(dirname(file), { recursive: true });
  security('create-keychain', '-p', 'fake', file);
  cleanups.push(() => security('delete-keychain', file));
  security('set-keychain-settings', file);
  for (const service of ['hancrafted-isolated-copilot', 'hancrafted-isolated-claude']) {
    security('add-generic-password', '-a', 'someone', '-s', service, '-w', TOKEN, file);
  }
}

function commitAll(message: string): string {
  git('add', '--all');
  git('commit', '--quiet', '--message', message);
  return git('rev-parse', 'HEAD').trim();
}

function putSet(folder: string, codeAt: string): void {
  const set = { codeAt, bars: { type: 1 }, keywords: {}, cases: [scoreCase(1)] };
  put(join(folder, 'set.json'), JSON.stringify(set));
  put(join(folder, 'corrections.json'), '[]');
}

function putKeyIntoTheProject(root: string): void {
  const inside = join(project, 'nested/evals/issue/labels');
  put(join(project, 'beside/a.txt'), 'a');
  putSet(inside, 'abc1234');
  const withKey = commitAll('an older key');
  putSet(inside, withKey);
  putSet(join(root, 'copy'), withKey);
  commitAll('the key');
}

function buildProject(): void {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'issue-triage-')));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  project = join(root, 'project');
  home = join(root, 'home');
  for (const [name, script] of Object.entries({ 'stand-in.sh': STAND_IN, 'stand-in-claude.sh': CLAUDE_STAND_IN })) {
    put(join(project, name), script);
    chmodSync(join(project, name), 0o755);
  }
  put(join(project, 'issue-triage.config.yaml'), CONFIG);
  put(join(project, 'tickets.json'), JSON.stringify(TICKETS));
  git('init', '--quiet');
  const codeAt = commitAll('first');
  const set = { codeAt, bars: { type: 2 }, keywords: {}, cases: [scoreCase(1), scoreCase(2)] };
  put(join(root, 'labels/set.json'), JSON.stringify(set));
  put(join(root, 'labels/corrections.json'), '[]');
  putKeyIntoTheProject(root);
  fakeKeychain();
}

const triage = (id: string, agent = 'copilot') =>
  spawnSync(process.execPath, [entry, 'issue', 'triage', id, '--tickets', 'tickets.json', '--agent', agent, '--json'], {
    cwd: project,
    env: environment(),
    encoding: 'utf8',
  });

const score = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [entry, 'issue', 'score', 'labels', ...args], {
    cwd,
    env: environment(),
    encoding: 'utf8',
  });

const resultOf = (run: ReturnType<typeof triage>) => [run.status, JSON.parse(run.stdout) as unknown];

beforeAll(() => {
  if (onMac) buildProject();
}, SETUP_MILLISECONDS);

afterAll(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

describe('success cases', () => {
  it.runIf(onMac)(
    'prints the proposal of Claude, whose parser takes a message that starts with "-" for an option',
    () => {
      // ARRANGE
      const expected = [0, { ticket: '12', agent: 'claude', model: null, proposal: answer('stand-in Claude') }];
      // ACT
      const run = triage('12', 'claude');
      // ASSERT
      expect(resultOf(run)).toEqual(expected);
    },
  );

  it.runIf(onMac)('prints the proposal of an agent that ran in a copy, and leaves the project as it was', () => {
    // ARRANGE
    const expected = [0, { ticket: '12', agent: 'copilot', model: null, proposal: answer('stand-in token') }];
    const files = readdirSync(project).sort();
    // ACT
    const run = triage('12');
    // ASSERT
    expect(resultOf(run)).toEqual(expected);
    expect([git('status', '--porcelain'), readdirSync(project).sort()]).toEqual(['', files]);
  });

  it.runIf(onMac)('scores the cases of a set with a stand-in that ran in a copy of the commit of the set', () => {
    // ARRANGE
    const expected = '| type | agent | 2 of 2 | 2 of 2 | not judged | no |';
    // ACT
    const run = score(project, '--set', '../labels', '--model', 'm');
    // ASSERT
    expect([run.status, run.stdout.split('\n')]).toEqual([1, expect.arrayContaining([expected])]);
    expect(run.stdout).toContain('Stand-in: a script answered in place of copilot.');
    expect(git('status', '--porcelain')).toBe('');
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each([
    ['the working directory above the set', '.', 'nested/evals/issue/labels'],
    ['a working directory below the root', 'nested', 'evals/issue/labels'],
    ['a working directory beside the set', 'beside', '../nested/evals/issue/labels'],
    ['a copy of the set outside', '.', '../copy'],
  ])('starts no agent on a commit that holds the answer key, with %s', (_what, folder, set) => {
    // ARRANGE
    const expected = 'holds the answer key in nested/evals/issue/labels/';
    // ACT
    const run = score(
      join(project, folder),
      '--set',
      set,
      '--model',
      'm',
      '--config',
      join(project, 'issue-triage.config.yaml'),
    );
    // ASSERT
    expect([run.status, run.stdout]).toEqual([2, '']);
    expect(run.stderr).toContain(expected);
  });

  it.runIf(onMac)('exits 1 when Claude reports an error, also with a proposal and with code 0', () => {
    // ARRANGE
    const problem = `run the agent: the agent failed: ${JSON.stringify(answer('r'))}`;
    // ACT
    const run = triage('15', 'claude');
    // ASSERT
    expect(resultOf(run)).toEqual([1, { ticket: '15', agent: 'claude', model: null, problems: [problem] }]);
  });

  it.runIf(onMac)('exits 1 with the size and the limit for a ticket that is too long for an argument', () => {
    // ARRANGE
    const problem = /^run the agent: the message has 110\d{4} bytes, and an agent CLI takes at most 900000$/;
    // ACT
    const run = triage('17');
    // ASSERT
    expect(resultOf(run)).toMatchObject([1, { problems: [expect.stringMatching(problem)] }]);
  });

  it.runIf(onMac)('ends the agent and removes its copy when the command is stopped', async () => {
    // ARRANGE
    const temporary = join(home, 'temporary');
    mkdirSync(temporary, { recursive: true });
    const argv = [entry, 'issue', 'triage', '18', '--tickets', 'tickets.json'];
    const env = { ...environment(), TMPDIR: temporary };
    const agentIn = () => {
      const files = readdirSync(temporary).map((name) => join(temporary, name, 'copy/waiting'));
      const file = files.find((each) => existsSync(each));
      return file === undefined ? 0 : Number(readFileSync(file, 'utf8'));
    };
    // ACT
    const child = spawn(process.execPath, argv, { cwd: project, env, stdio: 'ignore' });
    const ended = new Promise((resolve) => child.on('close', resolve));
    const agent = await vi.waitUntil(agentIn, { timeout: 60_000, interval: 50 });
    child.kill('SIGTERM');
    const code = await ended;
    const isAlive = nodePorts().proc.isAlive(agent);
    // ASSERT
    expect([code, isAlive, readdirSync(temporary)]).toEqual([143, false, []]);
  });

  it.runIf(onMac)('exits 1 for a proposal with a quote that the ticket does not hold', () => {
    // ARRANGE
    const problem =
      'validate the proposal: fields.type[0].quote: is not in the title, the body or a comment of the ticket';
    // ACT
    const run = triage('13');
    // ASSERT
    expect(resultOf(run)).toEqual([1, { ticket: '13', agent: 'copilot', model: null, problems: [problem] }]);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('starts an agent with a ticket just below the longest message', () => {
    // ARRANGE
    const expected = [0, { ticket: '16', agent: 'copilot', model: null, proposal: answer('stand-in token') }];
    // ACT
    const run = triage('16');
    // ASSERT
    expect(resultOf(run)).toEqual(expected);
  });

  it.runIf(onMac)('exits 1 when the agent printed a proposal and ended with another code', () => {
    // ARRANGE
    const problem = 'run the agent: the agent ended with code 2';
    // ACT
    const run = triage('14');
    // ASSERT
    expect(resultOf(run)).toEqual([1, { ticket: '14', agent: 'copilot', model: null, problems: [problem] }]);
  });

  it('keeps the answer key out of the copy that the agent of a score reads', () => {
    // ARRANGE
    const root = sourceTreeRoot();
    const { codeAt } = JSON.parse(readFileSync(join(root, 'evals/issue/labels/set.json'), 'utf8')) as {
      codeAt: string;
    };
    // ACT
    const held = execFileSync('git', ['ls-tree', '-r', '--name-only', codeAt, '--', 'evals/issue'], { cwd: root });
    // ASSERT
    expect(held.toString()).toBe('');
  });

  it('reads the committed set and its corrections with the config of this repository', () => {
    // ARRANGE
    const expected = 'issue score: the set has no case "case-99"';
    // ACT
    const run = score(sourceTreeRoot(), '--model', 'm', '--only', 'case-99');
    // ASSERT
    expect([run.status, run.stderr.split('\n')[0]]).toEqual([2, expected]);
  });
});
