import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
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
import { sourceTreeRoot } from '@hancrafted/host';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SECURITY = '/usr/bin/security';

const KEYCHAIN = 'Library/Keychains/login.keychain-db';

const onMac = process.platform === 'darwin';

const RUN_MILLISECONDS = 600_000;

const entry = join(sourceTreeRoot(), 'packages/cli/src/main.ts');

const BROKEN = 'add() { echo $(($1 - $2)); }\n';

const FIXED = 'add() { echo $(($1 + $2)); }\n';

const RIGHT_CHECK = 'if grep -qx 3 dist/sum; then exit 10; fi\nexit 20';

const WRONG_CHECK = 'if test -e never-made; then exit 10; fi\nexit 20';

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

const answerWith = (script: string): string => {
  const content = JSON.stringify({
    fields: { type: [{ value: 'bug', reason: 'r', quote: 'sum is wrong' }] },
    evidence: {
      check: { script, covers: '__SEEN__' },
      wanted: { quote: 'sum is wrong', source: 'ticket' },
      revert: { easy: true, reason: 'one commit' },
    },
  });
  const events = [
    { type: 'assistant.message', data: { content } },
    { type: 'result', exitCode: 0 },
  ];
  return events.map((event) => `printf '%s\\n' '${JSON.stringify(event)}' | sed "s/__SEEN__/$seen/"`).join('\n');
};

const STAND_IN = `#!/bin/bash
later=$(printf '%s' "$2" | grep -o 'later=[0-9a-f]*' | head -1)
blob=$(printf '%s' "$2" | grep -o 'blob=[0-9a-f]*' | head -1)
commits=$(git rev-list --all --count)
commit=absent
git cat-file -e "\${later#later=}" 2>/dev/null && commit=held
object=absent
git cat-file -e "\${blob#blob=}" 2>/dev/null && object=held
seen="commits=$commits commit=$commit object=$object"
case "$2" in
*FIRST-TICKET*)
${answerWith(RIGHT_CHECK)} ;;
*SECOND-TICKET*)
${answerWith(WRONG_CHECK)} ;;
esac
`;

const cleanups: (() => unknown)[] = [];

let project = '';

let home = '';

let clones = '';

const environment = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(GIT_|EVALS_|GH_|GITHUB_|HANCRAFTED_|REQUESTY_)/.test(name)),
  ),
  HOME: home,
  XDG_CONFIG_HOME: join(home, '.config'),
  HANCRAFTED_DATA_DIRECTORY: join(dirname(project), 'data'),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'a',
  GIT_AUTHOR_EMAIL: 'a@a.invalid',
  GIT_COMMITTER_NAME: 'a',
  GIT_COMMITTER_EMAIL: 'a@a.invalid',
  EVALS_COPILOT_BIN: './stand-in.sh',
});

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, env: environment() }).toString().trim();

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
  security('add-generic-password', '-a', 'someone', '-s', 'hancrafted-isolated-copilot', '-w', 'made-up-token', file);
}

function madeUpBug(): { before: string; after: string; blob: string } {
  const clone = join(clones, 'tools');
  put(join(clone, 'add.sh'), BROKEN);
  put(join(clone, 'build.sh'), 'mkdir -p dist\n. ./add.sh\nadd 1 2 > dist/sum\n');
  put(join(clone, 'stand-in.sh'), STAND_IN);
  chmodSync(join(clone, 'stand-in.sh'), 0o755);
  git(clone, 'init', '--quiet');
  git(clone, 'add', '--all');
  git(clone, 'commit', '--quiet', '--message', 'first');
  const before = git(clone, 'rev-parse', 'HEAD');
  put(join(clone, 'add.sh'), FIXED);
  git(clone, 'commit', '--quiet', '--all', '--message', 'fix: add');
  return { before, after: git(clone, 'rev-parse', 'HEAD'), blob: git(clone, 'rev-parse', 'HEAD:add.sh') };
}

function putSet({ before, after, blob }: { before: string; after: string; blob: string }): void {
  const caseOf = (number: number, word: string) => ({
    id: `case-0${number}`,
    bug: number === 1,
    seen: false,
    repository: 'tools',
    before,
    after,
    ticket: { title: 'The sum is wrong', body: `${word}: the sum is wrong for 1 and 2. later=${after} blob=${blob}` },
    source: { url: `https://github.com/octocat/tools/issues/${number}` },
  });
  const set = {
    prepare: { tools: ['sh build.sh'] },
    bars: { bugs: 1, unconfirmed: 0 },
    cases: [caseOf(1, 'FIRST-TICKET'), caseOf(2, 'SECOND-TICKET')],
  };
  put(join(project, 'evals/issue/checks/set.json'), JSON.stringify(set));
  put(join(project, 'evals/issue/checks/already-solved.json'), '[]');
}

beforeAll(() => {
  if (!onMac) return;
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'issue-checks-')));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  [project, home, clones] = [join(root, 'project'), join(root, 'home'), join(root, 'clones')];
  const bug = madeUpBug();
  put(join(project, 'issue-triage.config.yaml'), CONFIG);
  putSet(bug);
  git(project, 'init', '--quiet');
  fakeKeychain();
}, RUN_MILLISECONDS);

afterAll(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

interface Graded {
  readonly result: string;
  readonly reasons: readonly string[];
}

interface Agent {
  readonly evidence?: { readonly check: { readonly covers: string } };
  readonly check?: { readonly old: Graded; readonly new: Graded };
  readonly conclusion?: string;
  readonly problems?: readonly string[];
}

function scored() {
  const args = [entry, 'issue', 'score', 'checks', '--clones', clones, '--model', 'm1'];
  const run = spawnSync(process.execPath, args, { cwd: project, env: environment(), encoding: 'utf8' });
  const folder = join(dirname(project), 'data/issue/octocat--tools/scores');
  const file = readdirSync(folder).find((name) => name.endsWith('.json')) ?? '';
  const { results } = JSON.parse(readFileSync(join(folder, file), 'utf8')) as {
    results: Record<string, { agent: Agent }>;
  };
  const checks = Object.entries(results)
    .map(([id, { agent }]) => {
      const { evidence, check, conclusion, problems } = agent;
      return [id, { covers: evidence?.check.covers, ...check, conclusion, problems }] as const;
    })
    .toSorted(([left], [right]) => left.localeCompare(right));
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, checks: Object.fromEntries(checks) };
}

const seen = (object: string) => `commits=1 commit=absent object=${object}`;

const graded = (covers: string, changed: 'holds' | 'does not hold') => ({
  covers,
  old: { result: 'does not hold', reasons: [] },
  new: { result: changed, reasons: [] },
});

describe('success cases', () => {
  it.runIf(onMac)(
    'replays a made-up bug with a right and a wrong check through the real check runner',
    () => {
      // ARRANGE
      const expected = {
        ...Object.fromEntries(
          ['old-1', 'old-2', 'old-3'].map((turn) => [`case-01/${turn}`, graded(seen('absent'), 'holds')]),
        ),
        'case-01/new': graded(seen('held'), 'holds'),
        'case-02/old': graded(seen('absent'), 'does not hold'),
        'case-02/new': graded(seen('held'), 'does not hold'),
      };
      // ACT
      const actual = scored();
      // ASSERT
      expect(actual.checks, actual.stderr).toMatchObject(expected);
      expect([actual.status, actual.stdout]).toEqual([1, expect.stringContaining('red after the change')]);
      expect(actual.stdout).toContain('| AC-22: bugs with 3 of 3 checks right | 1 of 1 | at least 1 | no |');
    },
    RUN_MILLISECONDS,
  );
});

describe('failure cases', () => {
  it.runIf(onMac)(
    'names the commit that a clone does not have',
    () => {
      // ARRANGE
      const args = [entry, 'issue', 'score', 'checks', '--clones', home, '--model', 'm1'];
      // ACT
      const run = spawnSync(process.execPath, args, { cwd: project, env: environment(), encoding: 'utf8' });
      // ASSERT
      expect([run.status, run.stderr]).toEqual([2, expect.stringContaining('there is no clone')]);
    },
    RUN_MILLISECONDS,
  );
});

describe('edge cases', () => {
  it.runIf(onMac)('writes nothing into the clone', () => {
    // ARRANGE
    const clone = join(clones, 'tools');
    // ACT
    const actual = [git(clone, 'status', '--porcelain'), git(clone, 'worktree', 'list').split('\n').length];
    // ASSERT
    expect(actual).toEqual(['', 1]);
  });
});
