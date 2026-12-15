import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { excerpt, GIT_IDENTITY, STALE_PREFIX } from './adopter-eval-environment.ts';
import { warmMirror } from './adopter-eval-mirror.ts';
import { invoke, note, type Result } from './adopter-eval-process.ts';
import { buildPrevious, PREVIOUS_COMMIT } from './update-e2e-previous.ts';

const MANIFEST = '.hancrafted/manifest.json';
const NETWORK_TIMEOUT_MILLISECONDS = 600_000;
const current = resolve(process.argv[2] ?? 'dist/hancrafted');

class Failure extends Error {}

interface Project {
  folder: string;
  path: string;
  environment: Record<string, string>;
}

const git = (project: Project, args: readonly string[]): Promise<Result> =>
  invoke({ command: 'git', args, cwd: project.folder, environment: project.environment });

function expectCode(label: string, ran: Result, code: number): void {
  if (ran.code !== code) throw new Failure(`${label}: expected exit ${code}\n  ${note(label, ran)}`);
}

async function treeChanges(project: Project): Promise<string[]> {
  const status = await git(project, ['status', '--porcelain', '--untracked-files=all']);
  return status.stdout.split('\n').filter((line) => line.trim() !== '');
}

async function commit(project: Project, message: string): Promise<void> {
  expectCode('git add', await git(project, ['add', '-A']), 0);
  expectCode(`git commit ${message}`, await git(project, [...GIT_IDENTITY, 'commit', '-q', '-m', message]), 0);
}

function run(project: Project, binary: string, args: readonly string[]): Promise<Result> {
  return invoke({
    command: binary,
    args,
    cwd: project.folder,
    path: project.path,
    environment: project.environment,
    timeoutMilliseconds: NETWORK_TIMEOUT_MILLISECONDS,
  });
}

async function newProject(parent: string, lock: string): Promise<Project> {
  const tools = join(parent, 'tools');
  mkdirSync(tools);
  writeFileSync(join(tools, 'gh'), '#!/bin/sh\nexit 1\n');
  chmodSync(join(tools, 'gh'), 0o755);
  const folder = join(parent, 'project');
  mkdirSync(folder);
  const mirror = await warmMirror(lock);
  console.log(`update e2e: ${mirror.report}`);
  const environment = { npm_config_prefer_offline: 'true', ...mirror.environment };
  const project = { folder, path: `${tools}${delimiter}${process.env.PATH ?? ''}`, environment };
  expectCode('git init', await git(project, ['init', '-q']), 0);
  return project;
}

function expectNoConflict(label: string, ran: Result): void {
  if (/^conflict\b/m.test(ran.stdout)) throw new Failure(`${label} reported a conflict: ${excerpt(ran.stdout)}`);
}

async function updateOnce(project: Project): Promise<void> {
  const drift = await run(project, current, ['update', '--check']);
  expectCode('update --check on the previous binary output', drift, 1);
  const untouched = await treeChanges(project);
  if (untouched.length > 0) throw new Failure(`update --check wrote: ${untouched.join(', ')}`);
  const applied = await run(project, current, ['update']);
  expectCode('update', applied, 0);
  expectNoConflict('update', applied);
  console.log(`update e2e: ${applied.stdout.split('\n').find((line) => line.startsWith('update:')) ?? 'no summary'}`);
  const changed = await treeChanges(project);
  if (!changed.some((line) => line.endsWith(MANIFEST))) throw new Failure(`update wrote no ${MANIFEST}`);
  await commit(project, 'update');
}

async function converged(project: Project): Promise<void> {
  const again = await run(project, current, ['update']);
  expectCode('second update', again, 0);
  const left = await treeChanges(project);
  if (left.length > 0) throw new Failure(`second update changed: ${left.join(', ')}`);
  expectCode('update --check after update', await run(project, current, ['update', '--check']), 0);
}

async function scenario(parent: string): Promise<void> {
  const previous = await buildPrevious(parent);
  const project = await newProject(parent, resolve('packages/init/assets/skills-lock.json'));
  await warmMirror(join(parent, 'previous', 'packages/init/assets/skills-lock.json'));
  expectCode('previous binary init --yes', await run(project, previous, ['init', '--yes']), 0);
  await commit(project, 'the project');
  await updateOnce(project);
  await converged(project);
}

const started = Date.now();
const parent = mkdtempSync(join(tmpdir(), `${STALE_PREFIX}update-`));
try {
  await scenario(parent);
  console.log(
    `update e2e: ${current} updated a project made at ${PREVIOUS_COMMIT.slice(0, 8)} in ${Math.round((Date.now() - started) / 1000)} s`,
  );
} catch (error) {
  console.error(`update e2e: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  rmSync(parent, { recursive: true, force: true, maxRetries: 3 });
}
