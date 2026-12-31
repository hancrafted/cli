import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { SYSTEM_TOOLS } from '../../../../tooling/acceptance/cases.ts';
import {
  commandLine,
  isolatedEnvironment,
  type Variables,
  writeFiles,
} from '../../../../tooling/acceptance/hancrafted.ts';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';

const STEPS_AFTER_THE_FIRST_COMMIT = '.git/then';
const CHECKS = '.git/checks-that-ran.txt';
const CHECKS_IN_ORDER = '.git/checks-in-order';
const REMOTE = '.git/remote.git';
const SHORT_NAME_LENGTH = 12;
const BRANCHES = ['refs/heads', 'refs/remotes'];
const COMMIT_NAME = /\b[0-9a-f]{40}\b/g;

function gitOutcome(folder: string, args: readonly string[]) {
  const env = isolatedEnvironment({ PATH: SYSTEM_TOOLS });
  return spawnSync('git', args, { cwd: folder, env, encoding: 'utf8', timeout: 110_000 });
}

export function gitIn(folder: string, ...args: readonly string[]): void {
  const { status, stderr } = gitOutcome(folder, args);
  if (status !== 0) throw new Error(`git ${args.join(' ')} exited ${status}: ${stderr}`);
}

function gitSays(folder: string, ...args: readonly string[]): string {
  const { stdout, stderr } = gitOutcome(folder, args);
  return `${stdout}${stderr}`;
}

export function setStepsAside(project: string): void {
  if (existsSync(join(project, 'then'))) renameSync(join(project, 'then'), join(project, STEPS_AFTER_THE_FIRST_COMMIT));
}

export function take(project: string, step: string): boolean {
  const files = join(project, STEPS_AFTER_THE_FIRST_COMMIT, step);
  if (!existsSync(files)) return false;
  cpSync(files, project, { recursive: true });
  return true;
}

export function moveInto(project: string, folder: string): void {
  const names = readdirSync(project).filter((name) => name !== '.git');
  mkdirSync(join(project, folder));
  for (const name of names) renameSync(join(project, name), join(project, folder, name));
}

export function commitAll(project: string, message: string): void {
  gitIn(project, 'add', '--all');
  gitIn(project, 'commit', '--quiet', '--no-verify', '--message', message);
}

export function addBranches(project: string): void {
  const steps = join(project, STEPS_AFTER_THE_FIRST_COMMIT, 'branch');
  for (const name of existsSync(steps) ? readdirSync(steps) : []) {
    gitIn(project, 'switch', '--quiet', '--create', name);
    take(project, join('branch', name));
    commitAll(project, name);
    gitIn(project, 'switch', '--quiet', 'topic');
  }
}

export function installHook(project: string, hook: 'pre-commit' | 'pre-push'): void {
  const [program, args] = commandLine('verify', hook === 'pre-commit' ? 'commit' : 'push', '--from-hook');
  const command = [program, ...args].map((word) => `'${word}'`).join(' ');
  writeFiles(project, { [`.git/hooks/${hook}`]: `#!/bin/sh\nexec ${command}\n` });
  chmodSync(join(project, '.git/hooks', hook), 0o755);
}

export function addRemote(project: string): void {
  gitIn(project, 'init', '--quiet', '--bare', join(project, REMOTE));
  gitIn(project, 'remote', 'add', 'origin', join(project, REMOTE));
}

export function addWorktreeOfHook(project: string, state: string, { name, pid }: { name: string; pid: number }): void {
  const worktrees = join(state, 'verify-worktrees');
  gitIn(project, 'worktree', 'add', '--quiet', '--detach', join(worktrees, name));
  writeFiles(worktrees, { [`${name}.owner.json`]: `${JSON.stringify({ pid })}\n` });
}

export function listChecksInOrder(project: string): void {
  writeFiles(project, { [CHECKS_IN_ORDER]: '' });
}

export function forgetChecks(project: string): void {
  rmSync(join(project, CHECKS));
}

const branchesAt = (project: string, commit: string): string =>
  gitSays(project, 'for-each-ref', '--format=%(refname:short)', `--points-at=${commit}`, ...BRANCHES)
    .trim()
    .replaceAll('\n', ' and ');

function checksThatRan(project: string): Tree {
  const file = join(project, CHECKS);
  if (!existsSync(file)) return {};
  const inOrder = existsSync(join(project, CHECKS_IN_ORDER));
  const ran = readFileSync(file, 'utf8').trim().split('\n');
  const lines = inOrder ? ran : ran.toSorted();
  const text = `${lines.join('\n')}\n`.replaceAll(COMMIT_NAME, (commit) => branchesAt(project, commit));
  return { [`observed/${inOrder ? 'checks-in-order' : 'checks-that-ran'}.txt`]: text };
}

function branchesOfTheRemote(project: string): Tree {
  if (!existsSync(join(project, REMOTE))) return {};
  const refs = gitSays(join(project, REMOTE), 'for-each-ref', '--format=%(refname): %(contents:subject)');
  return { 'observed/remote.txt': refs || 'nothing was pushed\n' };
}

export function observe(project: string): Tree {
  if (!existsSync(join(project, '.git'))) return {};
  return {
    ...checksThatRan(project),
    ...branchesOfTheRemote(project),
    'observed/last-commit.txt': gitSays(project, 'log', '-1', '--format=%s', '--name-status'),
    'observed/uncommitted.txt': gitSays(project, 'status', '--porcelain') || 'nothing\n',
    'observed/worktrees.txt': gitSays(project, 'worktree', 'list', '--porcelain').replaceAll(
      /^(?!worktree ).*\n/gm,
      '',
    ),
  };
}

const branchWords = (branch: string, commit: string): [string, string][] => [
  [branch, commit.slice(0, SHORT_NAME_LENGTH)],
  [`${branch} in full`, commit],
];

export function words(project: string): Variables {
  if (!existsSync(join(project, '.git'))) return {};
  const branches = gitSays(project, 'for-each-ref', '--format=%(refname:short) %(objectname)', ...BRANCHES);
  const lines = branches.split('\n').filter(Boolean);
  return {
    ...Object.fromEntries(
      lines.map((line) => line.split(' ')).flatMap(([branch, commit]) => branchWords(branch, commit)),
    ),
    'staged files': gitSays(project, 'write-tree').slice(0, SHORT_NAME_LENGTH),
  };
}
