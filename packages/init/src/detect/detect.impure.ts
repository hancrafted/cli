import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';

import type { AbsolutePath, Fs, ProcessResult } from '@hancrafted/kernel';

import { messageOf } from '../command/failure.impure.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import type { DetectPorts } from './detect.types.ts';
import {
  apiDependentTools,
  baseBranchOf,
  declaredBaseBranchOf,
  declaredDeps,
  effectiveComment,
  existingHarness,
  hooksTargetOf,
  hostnameOf,
  hostOf,
  packSourceOf,
  isTsupConfig,
  packageManagerOf,
  parseJsonObject,
  rootHuskyDeclarationOf,
  typescriptMajorOf,
  zoneGlobsOf,
} from './facts.pure.ts';
import type { Facts, GitSetting, HooksPath, MalformedBaseBranch, RootHuskyDeclaration } from './facts.types.ts';
import { readHarnessConfig } from './harness-config.impure.ts';

async function gitResult(ports: DetectPorts, cwd: AbsolutePath, args: string[]): Promise<ProcessResult> {
  const environment = ports.machine.baseEnvironment();
  try {
    return await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  } catch (error) {
    throw new Error(`git could not be started (${messageOf(error)}). Install git, put it on PATH and run again.`);
  }
}

async function git(ports: DetectPorts, cwd: AbsolutePath, args: string[]): Promise<string | undefined> {
  const { code, stdout } = await gitResult(ports, cwd, args);
  const out = stdout.trim();
  return code === 0 && out !== '' ? out : undefined;
}

const listingFailure = ({ code, stderr }: ProcessResult): string =>
  `git ls-files exited ${code} in a git working tree${stderr.trim() === '' ? '' : `: ${stderr.trim()}`}`;

async function trackedPaths(ports: DetectPorts, cwd: AbsolutePath): Promise<string[]> {
  const listed = await gitResult(ports, cwd, ['ls-files', '-z']);
  if (listed.code === 0) return listed.stdout.split('\0').filter((path) => path !== '');
  if ((await git(ports, cwd, ['rev-parse', '--is-inside-work-tree'])) !== 'true') return [];
  throw new Error(listingFailure(listed));
}

async function acceptedByGit(ports: DetectPorts, cwd: AbsolutePath, declared: unknown): Promise<boolean> {
  if (typeof declared !== 'string' || declared === '') return false;
  return (await git(ports, cwd, ['check-ref-format', '--branch', declared])) === declared;
}

const MALFORMED_BASE_BRANCH: Readonly<Record<MalformedBaseBranch, (value: unknown) => string>> = {
  'not-a-branch-name': (value) =>
    `harness.config.json sets baseBranch to ${JSON.stringify(value)}, which git does not accept as a branch name. ` +
    'Set it to the branch pull requests merge into, or remove the key to detect one. Nothing was changed.',
  'ref-shaped': (value) =>
    `harness.config.json sets baseBranch to ${JSON.stringify(value)}, which names a ref, not a branch. ` +
    'Set it to the branch name alone, such as "main". Nothing was changed.',
};

async function baseBranchAt(ports: DetectPorts, cwd: AbsolutePath, config: Record<string, unknown>): Promise<string> {
  const declared = declaredBaseBranchOf(config);
  const found = baseBranchOf({
    declared,
    declaredAcceptedByGit: await acceptedByGit(ports, cwd, declared),
    originHead: await git(ports, cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']),
    initDefaultBranch: await git(ports, cwd, ['config', 'init.defaultBranch']),
  });
  // decision: ARCH-012 §2
  if (found.kind === 'malformed') throw new UpdateStop(MALFORMED_BASE_BRANCH[found.reason](found.value));
  return found.branch;
}

function realPathOf(fs: Pick<Fs, 'realPath'>, path: string): string {
  const real = fs.realPath(path as AbsolutePath);
  if (real !== undefined) return real;
  const parent = dirname(path);
  return parent === path ? path : join(realPathOf(fs, parent), basename(path));
}

async function scopedHooksPath(
  ports: DetectPorts,
  cwd: AbsolutePath,
): Promise<Pick<HooksPath, 'scope' | 'value'> | undefined> {
  const local = await git(ports, cwd, ['config', '--local', '--type=path', '--get', 'core.hooksPath']);
  if (local !== undefined) return { scope: 'local', value: local };
  const inherited = await git(ports, cwd, ['config', '--type=path', '--get', 'core.hooksPath']);
  return inherited === undefined ? undefined : { scope: 'inherited', value: inherited };
}

const HUSKY_HOOKS_FOLDER = '.husky/_';

const HUSKY_8_HOOKS_FOLDER = '.husky';

const HUSKY_FOLDER = '.husky';

const inWorkingTree = (workingTreeRoot: string, path: string): string =>
  isAbsolute(path) ? normalize(path) : join(workingTreeRoot, path);

interface WorkingTree {
  readonly root: string;
  readonly folder: string;
}

async function workingTreeOf(ports: DetectPorts, cwd: AbsolutePath): Promise<WorkingTree> {
  const root = (await git(ports, cwd, ['rev-parse', '--show-toplevel'])) ?? cwd;
  const folder = relative(realPathOf(ports.fs, root), realPathOf(ports.fs, cwd)).split(sep).join('/');
  return { root, folder };
}

async function hooksPathOf(
  ports: DetectPorts,
  cwd: AbsolutePath,
  { root, folder }: WorkingTree,
): Promise<HooksPath | undefined> {
  const scoped = await scopedHooksPath(ports, cwd);
  if (scoped === undefined) return undefined;
  const real = (path: string): string => realPathOf(ports.fs, path);
  const husky = {
    ownHooks: real(join(cwd, HUSKY_HOOKS_FOLDER)),
    husky8Hooks: real(join(cwd, HUSKY_8_HOOKS_FOLDER)),
    rootHooks: real(join(root, HUSKY_HOOKS_FOLDER)),
    rootHusky8Hooks: real(join(root, HUSKY_8_HOOKS_FOLDER)),
    folder,
  };
  return { ...scoped, target: hooksTargetOf(real(inWorkingTree(root, scoped.value)), husky) };
}

export async function hooksPathAt(ports: DetectPorts, cwd: AbsolutePath): Promise<HooksPath | undefined> {
  return hooksPathOf(ports, cwd, await workingTreeOf(ports, cwd));
}

const COMMENT_KEY_PATTERN = '^core\\.comment(char|string)$';

const COMMENT_KEY_NAMES: Readonly<Record<string, string>> = {
  'core.commentchar': 'core.commentChar',
  'core.commentstring': 'core.commentString',
};

async function commentSettings(ports: DetectPorts, cwd: AbsolutePath, scope: readonly string[]): Promise<GitSetting[]> {
  const listed = await git(ports, cwd, ['config', ...scope, '--null', '--get-regexp', COMMENT_KEY_PATTERN]);
  return (listed ?? '')
    .split('\0')
    .filter((entry) => entry !== '')
    .map((entry) => {
      const [key = '', ...value] = entry.split('\n');
      return { key: COMMENT_KEY_NAMES[key] ?? key, value: value.join('\n') };
    });
}

function readJson(ports: DetectPorts, path: string): Record<string, unknown> {
  const read = ports.fs.read(path as AbsolutePath);
  return parseJsonObject(read.kind === 'text' ? read.text : undefined);
}

function rootHuskyOf(ports: DetectPorts, { root, folder }: WorkingTree): RootHuskyDeclaration | undefined {
  if (folder === '') return undefined;
  const husky = join(root, HUSKY_FOLDER);
  const hasHusky = ports.fs.kindOf(husky as AbsolutePath, true) === 'directory';
  return rootHuskyDeclarationOf(hasHusky, readJson(ports, join(root, 'package.json')).scripts, folder);
}

function sourcesOf(ports: DetectPorts, cwd: AbsolutePath, names: readonly string[]): string[] {
  return names.filter(isTsupConfig).flatMap((name) => {
    const read = ports.fs.read(join(cwd, name) as AbsolutePath);
    return read.kind === 'text' ? [read.text] : [];
  });
}

async function harnessConfigFacts(
  ports: DetectPorts,
  cwd: AbsolutePath,
): Promise<Pick<Facts, 'defaultBranch' | 'zoneGlobs' | 'packageGlob'>> {
  const config = parseJsonObject(readHarnessConfig(ports.fs, cwd));
  const defaultBranch = await baseBranchAt(ports, cwd, config);
  return { defaultBranch, zoneGlobs: zoneGlobsOf(config), packageGlob: config.packageGlob };
}

export async function detect(ports: DetectPorts, cwd: AbsolutePath): Promise<Facts> {
  const files = ports.fs.list(cwd)?.map((entry) => entry.name) ?? [];
  const pkg = readJson(ports, join(cwd, 'package.json'));
  const deps = declaredDeps(pkg);
  const installed = readJson(ports, join(cwd, 'node_modules', 'typescript', 'package.json')).version;
  const remote = await git(ports, cwd, ['remote', 'get-url', 'origin']);
  const workingTree = await workingTreeOf(ports, cwd);
  const exists = (name: string): boolean => ports.fs.kindOf(join(cwd, name) as AbsolutePath, true) !== undefined;
  return {
    ...(await harnessConfigFacts(ports, cwd)),
    packageManager: packageManagerOf(files),
    host: hostOf(remote),
    remoteHost: hostnameOf(remote),
    apiDependentTools: apiDependentTools(deps, { configSources: sourcesOf(ports, cwd, files), scripts: pkg.scripts }),
    typescriptMajor: typescriptMajorOf(installed, deps),
    commentString: effectiveComment(await commentSettings(ports, cwd, [])),
    localCommentSettings: await commentSettings(ports, cwd, ['--local', '--includes']),
    gitFolder: workingTree.folder,
    hooksPath: await hooksPathOf(ports, cwd, workingTree),
    rootHusky: rootHuskyOf(ports, workingTree),
    packSource: packSourceOf(await trackedPaths(ports, cwd)),
    existing: existingHarness({
      files,
      hasArchgateFolder: exists('.archgate'),
      deps,
      hasInstalledTypescriptEslint: exists(join('node_modules', 'typescript-eslint')),
    }),
  };
}
