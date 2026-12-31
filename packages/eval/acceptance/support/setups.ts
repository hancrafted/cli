import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import {
  git,
  REPOSITORY,
  temporaryFolder,
  type Variables,
  writeFiles,
} from '../../../../tooling/acceptance/hancrafted.ts';
import { readText } from '../../../../tooling/acceptance/repository.ts';
import { observe, RESULTS, STORE, SUITE } from './results.ts';

const SKILL_FILE = 'skills/greeter/SKILL.md';
const PROMPTFOO = 'node_modules/.bin/promptfoo';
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

function commitStart(project: string): void {
  mkdirSync(join(project, dirname(SUITE)), { recursive: true });
  renameSync(join(project, 'suite'), join(project, SUITE));
  commitAll(project, 'start');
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

function readyWithoutPromptfoo(project: string): Variables {
  link(project, 'programs/node', process.execPath);
  for (const path of [RESULTS, STORE]) keepOutside(project, path);
  return {
    PATH: [join(project, 'programs'), '/usr/bin', '/bin'].join(delimiter),
    ...ONLY_THIS_MACHINE,
    ...PROMPTFOO_PRINTS_ONLY_ERRORS,
  };
}

function ready(project: string): Variables {
  const promptfoo = join(REPOSITORY, PROMPTFOO);
  if (!existsSync(join(project, PROMPTFOO))) link(project, PROMPTFOO, promptfoo);
  return { ...readyWithoutPromptfoo(project), REAL_PROMPTFOO: promptfoo };
}

function startPhoenix(project: string): string {
  const folder = temporaryFolder();
  const address = join(folder, 'address.txt');
  const phoenix = spawn(process.execPath, [join(project, 'phoenix/stand-in.mjs'), address], { stdio: 'inherit' });
  onTestFinished(() => void phoenix.kill());
  const waiting = new Int32Array(new SharedArrayBuffer(4));
  for (let waited = 0; !existsSync(address); waited += POLL_MILLISECONDS) {
    if (waited > START_LIMIT_MILLISECONDS) throw new Error('the stand-in of Phoenix did not start');
    Atomics.wait(waiting, 0, 0, POLL_MILLISECONDS);
  }
  return readText(folder, 'address.txt');
}

const setups: Readonly<Record<string, Setup>> = {
  'the suite is evals/skills/greeter, all is committed': (project) => {
    commitStart(project);
    return ready(project);
  },
  'the suite is evals/skills/greeter, all is committed, promptfoo is not installed': (project) => {
    commitStart(project);
    return readyWithoutPromptfoo(project);
  },
  'the suite is evals/skills/greeter, the commit after the tag start changes the skill': (project) => {
    commitStart(project);
    git(project, 'tag', 'start');
    writeFiles(project, { [SKILL_FILE]: 'second edition\n' });
    commitAll(project, 'second edition');
    return ready(project);
  },
  'the suite is evals/skills/greeter, after the commit the skill is edited and gets a new file': (project) => {
    commitStart(project);
    writeFiles(project, { [SKILL_FILE]: 'a draft\n', 'skills/greeter/draft.md': 'a new file\n' });
    return ready(project);
  },
  'the suite is evals/skills/greeter, Phoenix does not run': (project) => {
    commitStart(project);
    return { ...ready(project), ...allRequestsTo(NOBODY_LISTENS) };
  },
  'the suite is evals/skills/greeter, Phoenix runs': (project) => {
    commitStart(project);
    return { ...ready(project), ...allRequestsTo(startPhoenix(project)) };
  },
};

export const support = { setups, observe };
