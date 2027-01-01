import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type Setup, type Support, SYSTEM_TOOLS } from '../../../../tooling/acceptance/cases.ts';
import { commandLine, runHancrafted, temporaryFolder, writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';
import { addRemote, gitIn, installHook, observe, take, words } from './repository.ts';
import { support as shared } from './setups.ts';

const CONFIG = 'hancrafted.config.yaml';
const HOOK = '.git/hooks/pre-push';
const HOOK_OUTPUT = '.git/output-of-the-pre-push-hook.txt';
const RUN_BY_HAND = '.git/exit-code-of-the-run-by-hand.txt';
const CHECKS = '.git/checks-that-ran.txt';
const PASS_STAMP = '.git/hancrafted/push-stamp.json';
const CHECKS_TO_NAME = ['archgate', 'fallow', 'knip', 'markdown', 'mutation', 'oxfmt', 'oxlint', 'vitest', 'typecheck'];

const branchTopic: Setup = (project) => shared.setups?.['branch topic']?.(project);

const shellCommand = (...args: readonly string[]): string =>
  commandLine(...args)
    .flat()
    .map((word) => `'${word}'`)
    .join(' ');

function withQuietPushHook(project: string): void {
  addRemote(project);
  const command = shellCommand('verify', 'push', '--from-hook');
  writeFiles(project, { [HOOK]: `#!/bin/sh\nexec ${command} > '${join(project, HOOK_OUTPUT)}' 2>&1\n` });
  chmodSync(join(project, HOOK), 0o755);
}

const companyConfig = (testBudgetMilliseconds: number): string =>
  `verify:\n  testBudgetMilliseconds: ${testBudgetMilliseconds}\n`;

function changeParentAfterVerifyPush(project: string): void {
  const company = temporaryFolder();
  writeFiles(company, { [CONFIG]: companyConfig(3000) });
  const parent = relative(project, join(company, CONFIG));
  writeFiles(project, { [CONFIG]: `extends: ${parent}\nproject:\n  documentFiles: [docs/**/*.md]\n` });
  branchTopic(project);
  withQuietPushHook(project);
  const { status } = runHancrafted(['verify', 'push'], { cwd: project, env: { PATH: SYSTEM_TOOLS } });
  writeFiles(project, { [RUN_BY_HAND]: `${status}\n` });
  rmSync(join(project, CHECKS), { force: true });
  writeFiles(company, { [CONFIG]: companyConfig(4000) });
}

const setups: Readonly<Record<string, Setup>> = {
  'branch topic with the pre-commit hook, src/sum.ts is staged as docs/sum.md': (project) => {
    branchTopic(project);
    gitIn(project, 'mv', 'src/sum.ts', 'docs/sum.md');
    installHook(project, 'pre-commit');
  },
  'branch topic with a pre-push hook that writes its output to a file': (project) => {
    branchTopic(project);
    withQuietPushHook(project);
  },
  'verify push ran by hand, then the missing tool was installed': (project) => {
    branchTopic(project);
    withQuietPushHook(project);
    runHancrafted(['verify', 'push'], { cwd: project, env: { PATH: SYSTEM_TOOLS } });
    rmSync(join(project, CHECKS), { force: true });
    if (!take(project, 'after/edit')) throw new Error('the case installs no tool in then/after/edit');
  },
  'verify push passed by hand, then a parent config outside the repository changed': changeParentAfterVerifyPush,
  'branch topic': branchTopic,
};

function refusalOfTheHook(project: string): string | undefined {
  const file = join(project, HOOK_OUTPUT);
  if (!existsSync(file)) return undefined;
  const failures = readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('✖'));
  return failures.length === 0 ? undefined : failures.join('\n');
}

function observeRunByHand(project: string): Tree {
  const file = join(project, RUN_BY_HAND);
  return existsSync(file) ? { 'observed/exit-code-of-the-run-by-hand.txt': readFileSync(file, 'utf8') } : {};
}

function observeRefusal(project: string): Tree {
  const seen = { ...observe(project), ...observeRunByHand(project) };
  const refusal = refusalOfTheHook(project);
  if (refusal === undefined) return seen;
  const { 'observed/checks-that-ran.txt': _checks, ...rest } = seen;
  const others = existsSync(join(project, PASS_STAMP)) ? { ...rest, 'observed/pass-stamp.txt': 'written\n' } : rest;
  const named = CHECKS_TO_NAME.filter((name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(refusal));
  if (named.length === 0) return others;
  return { ...others, 'observed/checks-named-in-the-refusal.txt': `${named.join('\n')}\n` };
}

export const proofSupport: Support = {
  setups,
  observe: observeRefusal,
  words: (project) => ({ ...words(project), hancrafted: shellCommand() }),
};
