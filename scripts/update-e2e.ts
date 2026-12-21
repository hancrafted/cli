import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { excerpt, GIT_IDENTITY, STALE_PREFIX } from './adopter-eval-environment.ts';
import { warmMirror } from './adopter-eval-mirror.ts';
import { invoke, note, type Result } from './adopter-eval-process.ts';
import {
  BEFORE_THE_MANIFEST,
  buildPrevious,
  ColdCache,
  coldCacheCause,
  FIRST_MANIFEST,
  type Network,
  npmEnvironment,
  retryNetwork,
  WARM_STEP,
} from './update-e2e-previous.ts';

const MANIFEST = '.hancrafted/manifest.json';
const NETWORK_TIMEOUT_MILLISECONDS = 600_000;
const options = process.argv.slice(2);
const current = resolve(options.find((option) => !option.startsWith('--')) ?? 'dist/hancrafted');
const network: Network = options.includes('--warm') ? 'warm' : 'offline';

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

async function routedMirror(lock: string, network: Network): Promise<Record<string, string>> {
  const mirror = await warmMirror(lock, { fetch: network === 'warm' });
  console.log(`update e2e: ${mirror.report}`);
  if (Object.keys(mirror.environment).length === 0) throw new Failure(`${mirror.report}; run ${WARM_STEP} once`);
  return mirror.environment;
}

async function newProject(parent: string, locks: readonly string[], network: Network): Promise<Project> {
  const tools = join(parent, 'tools');
  mkdirSync(tools, { recursive: true });
  writeFileSync(join(tools, 'gh'), '#!/bin/sh\nexit 1\n');
  chmodSync(join(tools, 'gh'), 0o755);
  const folder = mkdtempSync(join(parent, 'project-'));
  let mirror: Record<string, string> = {};
  for (const lock of locks) mirror = await routedMirror(lock, network);
  const environment = { ...npmEnvironment(network), ...mirror };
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

async function formatted(project: Project, label: string): Promise<void> {
  const oxfmt = join(project.folder, 'node_modules/oxfmt/bin/oxfmt');
  const ran = await run(project, process.execPath, [oxfmt, '--check', '.']);
  if (ran.code !== 0)
    throw new Failure(`oxfmt --check after ${label} names files update or init wrote:\n  ${note('oxfmt', ran)}`);
}

async function converged(project: Project): Promise<void> {
  const again = await run(project, current, ['update']);
  expectCode('second update', again, 0);
  const left = await treeChanges(project);
  if (left.length > 0) throw new Failure(`second update changed: ${left.join(', ')}`);
  expectCode('update --check after update', await run(project, current, ['update', '--check']), 0);
}

function expectInit(ran: Result): void {
  const cause = ran.code === 0 ? undefined : coldCacheCause(`${ran.stdout}${ran.stderr}`);
  if (cause !== undefined)
    throw new ColdCache(
      cause,
      `the npm cache lacks a package the previous init installs; run ${WARM_STEP} once\n  ${note('init', ran)}`,
    );
  expectCode('previous binary init --yes', ran, 0);
}

async function scenario(parent: string, previousCommit: string, network: Network): Promise<void> {
  const previous = await buildPrevious(parent, previousCommit, network);
  const locks = [
    resolve('packages/init/assets/skills-lock.json'),
    join(parent, `previous-${previousCommit.slice(0, 8)}`, 'packages/init/assets/skills-lock.json'),
  ];
  const project = await newProject(parent, locks, network);
  expectInit(await run(project, previous, ['init', '--yes']));
  await commit(project, 'the project');
  await formatted(project, 'the previous init');
  await updateOnce(project);
  await formatted(project, 'update');
  await converged(project);
}

const SCENARIOS = [BEFORE_THE_MANIFEST, FIRST_MANIFEST];

async function attempt(parent: string, previousCommit: string, network: Network): Promise<Network> {
  await scenario(mkdtempSync(join(parent, `${network}-`)), previousCommit, network);
  return network;
}

async function scenarioOnce(parent: string, previousCommit: string): Promise<Network> {
  try {
    return await attempt(parent, previousCommit, network);
  } catch (error) {
    if (!(error instanceof ColdCache)) throw error;
    const retry = retryNetwork(network, error.uncached);
    if (retry === undefined) throw error;
    console.warn(
      `update e2e: warning: the npm cache cannot answer ${error.uncached} for the project made at ${previousCommit.slice(0, 8)}; the scenario runs once more with the network`,
    );
    return attempt(parent, previousCommit, retry);
  }
}

const started = Date.now();
const parent = mkdtempSync(join(tmpdir(), `${STALE_PREFIX}update-`));
try {
  for (const commit of SCENARIOS) {
    const began = Date.now();
    const ran = await scenarioOnce(parent, commit);
    console.log(
      `update e2e: ${current} updated a project made at ${commit.slice(0, 8)} in ${Math.round((Date.now() - began) / 1000)} s (${ran})`,
    );
  }
  console.log(`update e2e: ${SCENARIOS.length} scenarios in ${Math.round((Date.now() - started) / 1000)} s`);
} catch (error) {
  console.error(`update e2e: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  rmSync(parent, { recursive: true, force: true, maxRetries: 3 });
}
