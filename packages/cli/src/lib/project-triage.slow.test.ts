import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sourceTreeRoot } from '@hancrafted/host';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SECURITY = '/usr/bin/security';

const KEYCHAIN = 'Library/Keychains/login.keychain-db';

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 120_000;

const entry = join(sourceTreeRoot(), 'packages/cli/src/main.ts');

const example = join(sourceTreeRoot(), 'packages/issue/examples/bakery');

const answered = (title: string, priority: string, team: string): string => {
  const choice = (value: string) => [{ value, reason: `it is ${value}`, quote: title }];
  const content = JSON.stringify({ fields: { priority: choice(priority), team: choice(team) } });
  const events = [
    { type: 'assistant.message', data: { content } },
    { type: 'result', exitCode: 0 },
  ];
  return events.map((event) => `printf '%s\\n' '${JSON.stringify(event)}'`).join('\n');
};

const STAND_IN = `#!/bin/bash
case "$2" in
*"Milk fridge is warm"*) ${answered('Milk fridge is warm', 'P1', 'counter')} ;;
*"Price sign faded"*) ${answered('Price sign faded', 'P3', 'counter')} ;;
*"Rolls arrived late"*) ${answered('Rolls arrived late', 'P2', 'vans')} ;;
*"Big mixer stops"*) ${answered('Big mixer stops', 'P2', 'bakehouse')} ;;
esac
`;

let root = '';

let project = '';

let home = '';

const cleanups: (() => unknown)[] = [];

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
});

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

const git = (...args: string[]): void => void execFileSync('git', args, { cwd: project, env: environment() });

function buildProject(): void {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'issue-project-')));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  project = join(root, 'bakery');
  home = join(root, 'home');
  cpSync(example, project, { recursive: true });
  put(join(project, 'stand-in.sh'), STAND_IN);
  chmodSync(join(project, 'stand-in.sh'), 0o755);
  put(join(project, 'README.md'), '# Bakery\n');
  git('init', '--quiet');
  git('add', 'README.md', 'stand-in.sh');
  git('commit', '--quiet', '--message', 'first');
  fakeKeychain();
}

function commitAnswers(): void {
  const folder = join(project, 'committed');
  if (existsSync(folder)) return;
  cpSync(join(project, 'score'), folder, { recursive: true });
  put(join(folder, 'answers.json'), `${readFileSync(join(folder, 'answers.json'), 'utf8')}\n`);
  git('add', 'committed');
  git('commit', '--quiet', '--message', 'answers');
  put(join(folder, 'answers.json'), `${readFileSync(join(folder, 'answers.json'), 'utf8')}\n`);
  symlinkSync(folder, join(project, 'linked'));
}

const issue = (...args: string[]) =>
  spawnSync(process.execPath, [entry, 'issue', ...args], { cwd: project, env: environment(), encoding: 'utf8' });

const list = () => issue('triage', '--all', '--tickets', 'tickets.json', '--json');

interface Listed {
  readonly result: string;
  readonly rows: readonly { readonly id: string; readonly values?: { readonly priority: readonly string[] } }[];
}

const listedBy = ({ stdout }: { stdout: string }): Listed => JSON.parse(stdout) as Listed;

beforeAll(() => {
  if (onMac) buildProject();
}, SETUP_MILLISECONDS);

afterAll(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

describe('success cases', () => {
  it.runIf(onMac)('lists the tickets of the example project from its files alone, most urgent first', () => {
    // ARRANGE
    const expected = [
      ['SB-101', 'P1'],
      ['SB-103', 'P2'],
      ['SB-104', 'P2'],
      ['SB-102', 'P3'],
    ];
    // ACT
    const run = list();
    // ASSERT
    expect([run.status, listedBy(run).rows.map((row) => [row.id, row.values?.priority[0]])]).toEqual([0, expected]);
  });

  it.runIf(onMac)('scores its answers and compares two lists, without a change to the project', () => {
    // ARRANGE
    const expected = '| priority (P1) | agent | 1 of 1 | 1 of 1 | 0 | 0 | 0 | 0 | not judged |';
    const [first, second] = [listedBy(list()), listedBy(list())];
    // ACT
    const scored = issue('score', 'labels', '--set', 'score', '--model', 'stand-in');
    const compared = issue('compare', first.result, second.result);
    // ASSERT
    expect(scored.stdout.split('\n')).toContain(expected);
    expect([compared.status, compared.stdout.includes('Changed decisions: 0.')]).toEqual([0, true]);
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each([
    ['its own name', 'committed'],
    ['its name in other letters', 'COMMITTED'],
    ['a link to it', 'linked'],
  ])('starts no score when the commit holds the answers and --set gives %s', (_how, set) => {
    // ARRANGE
    commitAnswers();
    // ACT
    const run = issue('score', 'labels', '--set', set, '--model', 'stand-in');
    // ASSERT
    expect([run.status, run.stderr.includes('holds the answer key')]).toEqual([2, true]);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('writes nothing into the project', () => {
    // ARRANGE
    const changes = () => execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: project, env: environment() });
    const before = changes().toString();
    // ACT
    list();
    // ASSERT
    expect(changes().toString()).toBe(before);
  });
});
