import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { type Approval, approvalsOf, isAcceptanceFile, newApprovals, refusalsOf } from './acceptance-lock.ts';

const APPROVALS = 'scripts/acceptance-changes.json';
const INTEGRATION_BRANCH = 'refs/remotes/origin/epic/vision-refactor';
const DEFAULT_BRANCH = 'refs/remotes/origin/main';

function git(...args: string[]): string {
  const result = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} exited ${result.status}: ${result.stderr.trim()}`);
  return result.stdout;
}

const pathsOf = (listing: string): string[] => listing.split('\0').filter(isAcceptanceFile);

function showAt(commit: string, path: string): string {
  const result = spawnSync('git', ['show', `${commit}:${path}`], { encoding: 'latin1', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git show ${commit}:${path} exited ${result.status}`);
  return result.stdout;
}

const isLink = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

const isPresent = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

const textAsGitStoresIt = (path: string): string =>
  isLink(path) ? readlinkSync(path, 'latin1') : readFileSync(path, 'latin1');

const sha256Of = (text: string): string => createHash('sha256').update(text, 'latin1').digest('hex');

const commitsSince = (ref: string): number => Number(git('rev-list', '--count', `${ref}..HEAD`));

function targetRef(): string {
  const { GITHUB_BASE_REF: target } = process.env;
  if (target !== undefined && target !== '') return `refs/remotes/origin/${target}`;
  const refs = git('for-each-ref', '--format=%(refname)', DEFAULT_BRANCH, INTEGRATION_BRANCH)
    .split('\n')
    .filter(Boolean);
  const [nearest] = refs
    .map((ref) => ({ ref, distance: commitsSince(ref) }))
    .toSorted((a, b) => a.distance - b.distance);
  if (nearest === undefined) throw new Error('no branch to compare with: fetch origin/main first');
  return nearest.ref;
}

const NEWLINE = 10;

function filesAt(commit: string, paths: readonly string[]): Map<string, string> {
  const input = paths.map((path) => `${commit}:${path}\n`).join('');
  const result = spawnSync('git', ['cat-file', '--batch'], { input, maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git cat-file --batch exited ${result.status}`);
  let at = 0;
  return new Map(
    paths.map((path) => {
      const start = result.stdout.indexOf(NEWLINE, at) + 1;
      const size = Number(/ blob (\d+)$/.exec(result.stdout.toString('latin1', at, start - 1))?.[1]);
      if (Number.isNaN(size)) throw new Error(`git cat-file has no file ${path} at ${commit}`);
      at = start + size + 1;
      return [path, result.stdout.toString('latin1', start, start + size)];
    }),
  );
}

function approvalsAt(commit: string): Approval[] {
  const exists = git('ls-tree', '--name-only', commit, '--', APPROVALS) !== '';
  return exists ? approvalsOf(JSON.parse(showAt(commit, APPROVALS))) : [];
}

function main(): void {
  const target = targetRef();
  const base = git('merge-base', 'HEAD', target).trim();
  const before = pathsOf(git('ls-tree', '-r', '-z', '--name-only', base));
  const now = pathsOf(git('ls-files', '-z', '--cached', '--others', '--exclude-standard')).filter((path) =>
    isPresent(path),
  );
  const refusals = refusalsOf({
    base: filesAt(base, before),
    head: new Map(now.map((path) => [path, textAsGitStoresIt(path)])),
    approvals: newApprovals(approvalsAt(base), approvalsOf(JSON.parse(readFileSync(APPROVALS, 'utf8')))),
    sha256Of,
  });
  for (const { path, what, sha256 } of refusals)
    console.error(
      `${path}: ${what} since ${target}. The Maintainer approves this first; then ${APPROVALS} names path, sha256 "${sha256}" and approvedIn.`,
    );
  if (before.length === 0)
    console.log(`acceptance lock: ${target} holds no Acceptance suite, so nothing is protected yet`);
  else if (refusals.length === 0)
    console.log(`acceptance lock: ${before.length} files of ${target} are unchanged or approved`);
  process.exitCode = refusals.length === 0 ? 0 : 1;
}

main();
