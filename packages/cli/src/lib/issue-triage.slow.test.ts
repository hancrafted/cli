import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
import { delimiter, dirname, join } from 'node:path';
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

const SCRIPTS = {
  SOLVED: 'test -f issue-triage.config.yaml && exit 10\nexit 20',
  UNSOLVED: 'test -f no-such-file && exit 10\nexit 20',
  HIDDEN: 'echo printed-$((40 + 2)); curl -s -m 2 https://hancrafted.invalid >/dev/null 2>&1 || true\nexit 10',
  BROKEN: 'exit 1',
} as const;

const evidenceAnswer = (script: string) => ({
  ...answer('r'),
  evidence: {
    check: { script, covers: 'the link' },
    wanted: { quote: 'broken link', source: 'ticket' },
    revert: { easy: true, reason: 'one commit' },
  },
});

const EVIDENCE_CASES = Object.entries(SCRIPTS)
  .map(([name, script]) => `*EVIDENCE-${name}*) ${events(evidenceAnswer(script))} ;;`)
  .join('\n');

const STAND_IN = `#!/bin/bash
case "$2" in
${EVIDENCE_CASES}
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
  needs-triage: { label: needs-triage, meaning: waits, transitions: [] }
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

const EVIDENCE_CONFIG = CONFIG.replace(
  'needs-triage: { label: needs-triage, meaning: waits, transitions: [] }',
  `needs-triage: { label: needs-triage, meaning: waits, transitions: [{ to: needs-refinement, by: human, guard: otherwise },
      { to: ready-for-agent, by: human, guard: ready }, { to: done, by: human, guard: solved }, { to: gone, by: human, guard: gone }] }
  needs-refinement: { label: needs-refinement, meaning: more, transitions: [] }
  ready-for-agent: { label: ready-for-agent, meaning: ready, transitions: [] }
  done: { meaning: solved, closeAs: completed, transitions: [] }
  gone: { meaning: gone, closeAs: not planned, transitions: [] }`,
);

const WRITES_CONFIG = CONFIG.replace('step: 1', 'step: 2, since: 2026-12-01T00:00:00Z, bar: { score: labels }');

const ticket = (number: number, body: string) => ({
  number,
  title: 'The check accepts a broken link',
  body,
  labels: [{ name: 'needs-triage' }],
  state: 'OPEN',
  author: { login: 'octocat' },
  updatedAt: '2026-12-01T00:00:00Z',
  comments: [],
  url: `https://github.com/octocat/tools/issues/${number}`,
});

const TICKETS = [
  ticket(12, 'plain'),
  ticket(13, 'ASK-FOR-A-FALSE-QUOTE'),
  ticket(14, 'ASK-FOR-ANOTHER-CODE'),
  ticket(15, 'ASK-FOR-AN-ERROR'),
  ticket(16, 'x'.repeat(890_000)),
  ticket(17, 'x'.repeat(1_100_000)),
  ticket(18, 'ASK-TO-WAIT'),
  ticket(19, 'plain'),
  ticket(20, 'EVIDENCE-SOLVED'),
  ticket(21, 'EVIDENCE-UNSOLVED'),
  ticket(22, 'EVIDENCE-HIDDEN'),
  ticket(23, 'EVIDENCE-BROKEN'),
];

const GH_STAND_IN = `#!/bin/bash
here="\${0%/*}"
echo "$1 $2 $3" >> "$here/calls"
case "$1 $2 $3" in
'issue edit 12'|'issue comment 19') test -e "$here/writing" || { echo $$ > "$here/writing"; sleep 60; } ;;
esac
case "$1 $2" in
'label list') echo '[{"name":"bug"}]' ;;
'issue list') echo '[{"number":18,"createdAt":"2026-12-01T00:00:00Z"},{"number":12,"createdAt":"2026-12-02T00:00:00Z"}]' ;;
'issue view') cat "$here/$3.json" ;;
'issue edit') labelled=$(sed 's/"labels":\\[/"labels":[{"name":"bug"},/' "$here/$3.json")
  echo "$labelled" > "$here/$3.json" ;;
'api repos/'*) echo '{"permission":"write","role_name":"write"}' ;;
esac
`;

const scoreCase = (number: number, body = 'plain') => ({
  id: `case-0${number}`,
  ticket: {
    id: String(number),
    title: 'The check accepts a broken link',
    body,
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
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(GIT_|EVALS_|GH_|GITHUB_|HANCRAFTED_|REQUESTY_)/.test(name)),
  ),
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

function putProgram(file: string, script: string): void {
  put(file, script);
  chmodSync(file, 0o755);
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
  putProgram(join(project, 'stand-in.sh'), STAND_IN);
  putProgram(join(project, 'stand-in-claude.sh'), CLAUDE_STAND_IN);
  put(join(project, 'issue-triage.config.yaml'), CONFIG);
  put(join(project, 'tickets.json'), JSON.stringify(TICKETS));
  put(join(project, 'writes.config.yaml'), WRITES_CONFIG);
  put(join(project, 'evidence.config.yaml'), EVIDENCE_CONFIG);
  git('init', '--quiet');
  const codeAt = commitAll('first');
  const set = { codeAt, bars: { type: 2 }, keywords: {}, cases: [scoreCase(1), scoreCase(2)] };
  put(join(root, 'labels/set.json'), JSON.stringify(set));
  put(join(root, 'labels/corrections.json'), '[]');
  const waiting = { ...set, cases: [scoreCase(1, 'ASK-TO-WAIT'), scoreCase(2)] };
  put(join(root, 'waiting/set.json'), JSON.stringify(waiting));
  put(join(root, 'waiting/corrections.json'), '[]');
  put(join(project, '.git/info/exclude'), '/evals/\n');
  putKeyIntoTheProject(root);
  fakeKeychain();
}

const triage = (id: string, agent = 'copilot') =>
  spawnSync(process.execPath, [entry, 'issue', 'triage', id, '--tickets', 'tickets.json', '--agent', agent, '--json'], {
    cwd: project,
    env: environment(),
    encoding: 'utf8',
  });

const hiddenAttempt = async () => {
  const args = ['issue', 'triage', '22', '--tickets', 'tickets.json', '--config', 'evidence.config.yaml', '--json'];
  const child = spawn(process.execPath, [entry, ...args], { cwd: project, env: environment() });
  let out = '';
  child.stdout.on('data', (part: Buffer) => void (out += part.toString()));
  await new Promise((resolve) => child.on('close', resolve));
  return (JSON.parse(out) as { finding?: { check: { result: string } } }).finding?.check.result;
};

const evidenceOf = (id: string) => {
  const args = ['issue', 'triage', id, '--tickets', 'tickets.json', '--config', 'evidence.config.yaml', '--json'];
  const run = spawnSync(process.execPath, [entry, ...args], { cwd: project, env: environment(), encoding: 'utf8' });
  const { finding } = JSON.parse(run.stdout) as {
    finding?: { conclusion: string; check: { result: string; reasons: string[] } };
  };
  return { status: run.status, stderr: run.stderr, stdout: run.stdout, finding };
};

const score = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [entry, 'issue', 'score', 'labels', ...args], {
    cwd,
    env: environment(),
    encoding: 'utf8',
  });

function world() {
  const folder = realpathSync(mkdtempSync(join(home, 'world-')));
  const [temporary, bin, data] = ['temporary', 'bin', 'data'].map((name) => join(folder, name)) as [
    string,
    string,
    string,
  ];
  mkdirSync(temporary);
  putProgram(join(bin, 'gh'), GH_STAND_IN);
  for (const each of TICKETS) put(join(bin, `${each.number}.json`), JSON.stringify(each));
  const env = {
    ...environment(),
    TMPDIR: temporary,
    HANCRAFTED_DATA_DIRECTORY: data,
    PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`,
  };
  const pidIn = (file: string | undefined) =>
    file !== undefined && existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
  const stored = (name: string) => {
    const at = join(data, 'issue/octocat--tools', name);
    const names = existsSync(at) ? readdirSync(at) : [];
    return names.filter((file) => !file.includes('.lock-')).map((file) => join(at, file));
  };
  return {
    data,
    temporary,
    stored,
    agent: () =>
      pidIn(
        readdirSync(temporary)
          .map((name) => join(temporary, name, 'copy/waiting'))
          .find((each) => existsSync(each)),
      ),
    write: () => pidIn(join(bin, 'writing')),
    calls: () => readFileSync(join(bin, 'calls'), 'utf8').trim().split('\n'),
    run: (...args: string[]) =>
      spawnSync(process.execPath, [entry, 'issue', ...args], { cwd: project, env, encoding: 'utf8' }),
    stopped: async (started: () => number, ...args: string[]) => {
      const child = spawn(process.execPath, [entry, 'issue', ...args], { cwd: project, env, stdio: 'ignore' });
      const ended = new Promise((resolve) => child.on('close', resolve));
      const pid = await vi.waitUntil(started, { timeout: 60_000, interval: 50 });
      child.kill('SIGTERM');
      const code = await ended;
      return { code, isAlive: nodePorts().proc.isAlive(pid) };
    },
  };
}

const WITH_WRITES = ['--write', '--config', 'writes.config.yaml', '--model', 'm1'];

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

function earnedEntry({ run, stored }: ReturnType<typeof world>): string {
  const labels = join(project, 'evals/issue/labels');
  putSet(labels, 'abc1234');
  const setHash = sha256(readFileSync(join(labels, 'set.json'), 'utf8'));
  run('triage', '12', '--config', 'writes.config.yaml', '--model', 'm1');
  const [first = ''] = stored('decisions');
  const { skillHash, fieldsHash } = JSON.parse(readFileSync(first, 'utf8')) as Record<string, string>;
  const at = '2026-11-01T00:00:00Z';
  return JSON.stringify({
    ...{ kind: 'earned', part: 'labels', at, proof: { from: at } },
    version: { agent: 'copilot', model: 'm1', effort: null, skillHash, fieldsHash },
    ...{ bar: sha256(JSON.stringify(['labels', null, null])), setHash },
  });
}

function earnedWorld() {
  const earned = earnedEntry(world());
  const made = world();
  put(join(made.data, 'issue/octocat--tools/standings/earned.json'), earned);
  return made;
}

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
    const run = score(project, '--set', '../labels', '--model', 'm1');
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
    const config = join(project, 'issue-triage.config.yaml');
    // ACT
    const run = score(join(project, folder), '--set', set, '--model', 'm1', '--config', config);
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
    const { temporary, agent, stopped } = world();
    // ACT
    const actual = await stopped(agent, 'triage', '18', '--tickets', 'tickets.json');
    // ASSERT
    expect([actual, readdirSync(temporary)]).toEqual([{ code: 143, isAlive: false }, []]);
  });

  it.runIf(onMac)('begins no other write after a stop, and a later run sets the missing label', async () => {
    // ARRANGE
    const { write, stopped, stored, calls, run } = earnedWorld();
    const edit = 'issue edit 12';
    // ACT
    const actual = await stopped(write, 'triage', '12', ...WITH_WRITES);
    const [callsUntilTheStop, decisions, notes] = [calls(), stored('decisions'), stored('intents')];
    const later = run('triage', '12', ...WITH_WRITES);
    const summary = run('summary', '--json', '--config', 'writes.config.yaml');
    // ASSERT
    expect([actual, callsUntilTheStop.at(-1), decisions]).toEqual([{ code: 143, isAlive: false }, edit, []]);
    expect(notes).toHaveLength(1);
    expect([later.status, calls().filter((call) => call.startsWith('issue edit'))]).toEqual([0, [edit, edit]]);
    expect(JSON.parse(summary.stdout)).toMatchObject({
      tickets: [{ ticket: '12', unknownLabels: [], decisions: [{ verdicts: { labels: 'open' } }] }],
    });
  });

  it.runIf(onMac)(
    'records no decision and no failed comment when the comment after the labels was stopped',
    async () => {
      // ARRANGE
      const { write, stopped, stored, calls } = earnedWorld();
      // ACT
      const actual = await stopped(write, 'triage', '19', ...WITH_WRITES);
      // ASSERT
      expect([actual, stored('decisions')]).toEqual([{ code: 143, isAlive: false }, []]);
      expect(stored('intents')).toHaveLength(1);
      expect(calls().slice(-2)).toEqual(['issue edit 19', 'issue comment 19']);
    },
  );

  it.runIf(onMac)('takes no further ticket after a stop and records no failure of the agent', async () => {
    // ARRANGE
    const { agent, stopped, stored, calls } = world();
    // ACT
    const actual = await stopped(agent, 'triage', '--all', ...WITH_WRITES);
    // ASSERT
    expect(actual).toEqual({ code: 143, isAlive: false });
    expect([stored('decisions'), stored('intents')]).toEqual([[], []]);
    expect(calls().filter((call) => call.startsWith('issue'))).toEqual(['issue list --repo', 'issue view 18']);
  });

  it.runIf(onMac)('stores no failure for a case whose agent was stopped, and starts no further case', async () => {
    // ARRANGE
    const { agent, stopped, stored } = world();
    const options = ['--set', '../waiting', '--model', 'm1', '--parallel', '1'];
    // ACT
    const actual = await stopped(agent, 'score', 'labels', ...options);
    // ASSERT
    const results = stored('scores').map((file) => JSON.parse(readFileSync(file, 'utf8')) as unknown);
    expect(actual).toEqual({ code: 143, isAlive: false });
    expect(results).toMatchObject([{ complete: false, selected: ['case-01', 'case-02'], results: {} }]);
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
  it.runIf(onMac).each([
    ['20', 'solved', { result: 'solved', exitCode: 10, reasons: [] }],
    ['21', 'ready', { result: 'not solved', exitCode: 20, reasons: [] }],
    ['22', 'otherwise', { result: 'unusable', reasons: [expect.stringContaining('tried something forbidden')] }],
    [
      '23',
      'otherwise',
      { result: 'unusable', reasons: ['the script ended with code 1, and only 10 and 20 are a result'] },
    ],
  ])(
    'concludes of ticket %s that it is %s',
    (id, conclusion, check) => {
      // ARRANGE
      const expected = { conclusion, check };
      // ACT
      const actual = evidenceOf(id);
      // ASSERT
      expect(actual).toMatchObject({ status: 0, finding: expected });
    },
    SETUP_MILLISECONDS,
  );

  it.runIf(onMac)(
    'does not print what a check with a hidden attempt printed',
    () => {
      // ARRANGE
      const output = 'printed-42';
      // ACT
      const actual = evidenceOf('22');
      // ASSERT
      expect(actual.finding?.check.result).toBe('unusable');
      expect(actual.stdout).not.toContain(output);
    },
    SETUP_MILLISECONDS,
  );

  it.runIf(onMac)(
    'trusts no hidden attempt when two runs check at the same time',
    async () => {
      // ARRANGE
      const runs = Array.from({ length: 2 }, () => hiddenAttempt);
      // ACT
      const actual = await Promise.all(runs.map((run) => run()));
      // ASSERT
      expect(actual).toEqual(['unusable', 'unusable']);
    },
    SETUP_MILLISECONDS,
  );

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
    const run = score(sourceTreeRoot(), '--model', 'm1', '--only', 'case-99');
    // ASSERT
    expect([run.status, run.stderr.split('\n')[0]]).toEqual([2, expected]);
  });
});
