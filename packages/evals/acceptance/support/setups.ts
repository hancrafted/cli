import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { git, REPOSITORY, temporaryFolder, type Variables } from '../../../../tooling/acceptance/hancrafted.ts';
import { readText } from '../../../../tooling/acceptance/repository.ts';
import { NESTED_PROJECT, observe, RESULTS, STORE, SUITE } from './results.ts';

const SECOND_COMMIT = 'second-commit';
const UNCOMMITTED = 'uncommitted';
const NOT_THE_FIRST_COMMIT = [SECOND_COMMIT, UNCOMMITTED];
const PHOENIX = 'phoenix';
const HTTP_OK = 200;
const HTTP_ERROR = 500;
const SHORT_NAME_LENGTH = 7;
const PROMPTFOO = 'node_modules/.bin/promptfoo';
const QUICK_PROMPTFOO = 'packages/evals/acceptance/support/promptfoo-quick-version.sh';
const NOBODY_LISTENS = 'http://127.0.0.1:9';
const THIS_MACHINE = '127.0.0.1,localhost';
const START_LIMIT_MILLISECONDS = 20_000;
const POLL_MILLISECONDS = 20;

const allRequestsTo = (proxy: string): Variables => ({
  HTTP_PROXY: proxy,
  HTTPS_PROXY: proxy,
  http_proxy: proxy,
  https_proxy: proxy,
  ALL_PROXY: proxy,
  NO_PROXY: '',
  no_proxy: '',
  NODE_USE_ENV_PROXY: '1',
});

const ONLY_THIS_MACHINE: Variables = {
  ...allRequestsTo(NOBODY_LISTENS),
  NO_PROXY: THIS_MACHINE,
  no_proxy: THIS_MACHINE,
  OPENAI_BASE_URL: NOBODY_LISTENS,
  OPENAI_API_BASE_URL: NOBODY_LISTENS,
  ANTHROPIC_BASE_URL: NOBODY_LISTENS,
};

const PROMPTFOO_PRINTS_ONLY_ERRORS: Variables = { LOG_LEVEL: 'error' };

function commitStart(project: string, base = ''): void {
  mkdirSync(join(project, base, dirname(SUITE)), { recursive: true });
  renameSync(join(project, 'suite'), join(project, base, SUITE));
  commitAll(project, 'start');
}

function commitTwice(project: string): void {
  const outside = temporaryFolder();
  for (const name of NOT_THE_FIRST_COMMIT.filter((folder) => existsSync(join(project, folder))))
    renameSync(join(project, name), join(outside, name));
  commitStart(project);
  git(project, 'tag', 'start');
  if (existsSync(join(outside, SECOND_COMMIT))) {
    cpSync(join(outside, SECOND_COMMIT), project, { recursive: true });
    commitAll(project, 'second commit');
  }
  if (existsSync(join(outside, UNCOMMITTED))) cpSync(join(outside, UNCOMMITTED), project, { recursive: true });
}

function commitAll(project: string, message: string): void {
  git(project, 'add', '--force', '.');
  git(project, 'commit', '--quiet', '--message', message);
}

function link(project: string, path: string, target: string): void {
  mkdirSync(dirname(join(project, path)), { recursive: true });
  symlinkSync(target, join(project, path));
}

function keepOutside(project: string, path: string): void {
  const outside = temporaryFolder();
  const inside = join(project, path);
  if (existsSync(inside)) cpSync(inside, outside, { recursive: true });
  rmSync(inside, { recursive: true, force: true });
  link(project, path, outside);
}

function readyWithoutPromptfoo(project: string, base = ''): Variables {
  link(project, 'programs/node', process.execPath);
  for (const path of [RESULTS, STORE]) keepOutside(project, join(base, path));
  return {
    PATH: [join(project, 'programs'), '/usr/bin', '/bin'].join(delimiter),
    ...ONLY_THIS_MACHINE,
    ...PROMPTFOO_PRINTS_ONLY_ERRORS,
  };
}

function ready(project: string, { base = '', promptfoo = QUICK_PROMPTFOO } = {}): Variables {
  if (!existsSync(join(project, PROMPTFOO))) link(project, PROMPTFOO, join(REPOSITORY, promptfoo));
  return { ...readyWithoutPromptfoo(project, base), REAL_PROMPTFOO: join(REPOSITORY, PROMPTFOO) };
}

function startPhoenix(project: string, answer: number): string {
  const folder = temporaryFolder();
  const address = join(folder, 'address.txt');
  const standIn = [join(project, PHOENIX, 'stand-in.mjs'), address, String(answer)];
  const phoenix = spawn(process.execPath, standIn, { stdio: 'inherit' });
  onTestFinished(() => void phoenix.kill());
  const waiting = new Int32Array(new SharedArrayBuffer(4));
  for (let waited = 0; !existsSync(address) || readText(folder, 'address.txt') === ''; waited += POLL_MILLISECONDS) {
    if (waited > START_LIMIT_MILLISECONDS) throw new Error('the stand-in of Phoenix did not start');
    Atomics.wait(waiting, 0, 0, POLL_MILLISECONDS);
  }
  return readText(folder, 'address.txt');
}

export const ALL_COMMITTED = 'the suite is evals/skills/greeter, all is committed';

const setups: Readonly<Record<string, Setup>> = {
  [ALL_COMMITTED]: (project) => {
    commitStart(project);
    return ready(project);
  },
  'the suite is evals/skills/greeter, all is committed, promptfoo is not installed': (project) => {
    commitStart(project);
    return readyWithoutPromptfoo(project);
  },
  'the suite is evals/skills/greeter, all is committed, promptfoo itself says its version': (project) => {
    commitStart(project);
    return ready(project, { promptfoo: PROMPTFOO });
  },
  'the suite is packages/kit/evals/skills/greeter, all is committed, promptfoo is installed above packages': (
    project,
  ) => {
    commitStart(project, NESTED_PROJECT);
    return ready(project, { base: NESTED_PROJECT });
  },
  'the suite is evals/skills/greeter, the first commit is tagged start, then come second-commit and uncommitted': (
    project,
  ) => {
    commitTwice(project);
    return ready(project);
  },
  'the suite is evals/skills/greeter, Phoenix does not run': (project) => {
    commitStart(project);
    return { ...ready(project), ...allRequestsTo(NOBODY_LISTENS) };
  },
  'the suite is evals/skills/greeter, Phoenix runs': (project) => {
    commitStart(project);
    return { ...ready(project), ...allRequestsTo(startPhoenix(project, HTTP_OK)) };
  },
  'the suite is evals/skills/greeter, Phoenix answers each request with status 500': (project) => {
    commitStart(project);
    return { ...ready(project), ...allRequestsTo(startPhoenix(project, HTTP_ERROR)) };
  },
};

function words(project: string): Variables {
  const commit = git(project, 'rev-parse', 'HEAD');
  const start = git(project, 'for-each-ref', '--format=%(objectname)', 'refs/tags/start');
  return {
    commit: commit.slice(0, SHORT_NAME_LENGTH),
    'commit in full': commit,
    ...(start === '' ? {} : { start: start.slice(0, SHORT_NAME_LENGTH) }),
  };
}

export const support = { setups, observe, words };
