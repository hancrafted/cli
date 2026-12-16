import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Facts, GitSetting, HooksPath } from './facts.types.ts';
import {
  apiDependentTools,
  declaredDeps,
  existingHarness,
  hostnameOf,
  hostOf,
  isTsupConfig,
  packageManagerOf,
  parseJsonObject,
  typescriptMajorOf,
  zoneGlobsOf,
} from './facts.pure.ts';
import type { DetectPorts } from './detect.types.ts';

async function git(ports: DetectPorts, cwd: AbsolutePath, args: string[]): Promise<string | undefined> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc
    .run({ command: 'git', args, cwd, environment, output: 'capture' })
    .catch(() => undefined);
  const out = result?.stdout.trim() ?? '';
  return result?.code === 0 && out !== '' ? out : undefined;
}

async function defaultBranch(ports: DetectPorts, cwd: AbsolutePath): Promise<string> {
  const head = await git(ports, cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head) return head.replace(/^origin\//, '');
  return (await git(ports, cwd, ['config', 'init.defaultBranch'])) ?? 'main';
}

async function commentString(ports: DetectPorts, cwd: AbsolutePath): Promise<string> {
  const named = await git(ports, cwd, ['config', '--get', 'core.commentString']);
  return named ?? (await git(ports, cwd, ['config', '--get', 'core.commentChar'])) ?? '#';
}

async function hooksPathOf(ports: DetectPorts, cwd: AbsolutePath): Promise<HooksPath | undefined> {
  const local = await git(ports, cwd, ['config', '--local', '--get', 'core.hooksPath']);
  if (local !== undefined) return { scope: 'local', value: local };
  const inherited = await git(ports, cwd, ['config', '--get', 'core.hooksPath']);
  return inherited === undefined ? undefined : { scope: 'inherited', value: inherited };
}

const COMMENT_KEYS = ['core.commentChar', 'core.commentString'];

async function localCommentSettings(ports: DetectPorts, cwd: AbsolutePath): Promise<GitSetting[]> {
  const settings = await Promise.all(
    COMMENT_KEYS.map(async (key) => ({ key, value: await git(ports, cwd, ['config', '--local', '--get', key]) })),
  );
  return settings.flatMap(({ key, value }) => (value === undefined ? [] : [{ key, value }]));
}

function readJson(ports: DetectPorts, path: string): Record<string, unknown> {
  const read = ports.fs.read(path as AbsolutePath);
  return parseJsonObject(read.kind === 'text' ? read.text : undefined);
}

function sourcesOf(ports: DetectPorts, cwd: AbsolutePath, names: readonly string[]): string[] {
  return names.filter(isTsupConfig).flatMap((name) => {
    const read = ports.fs.read(join(cwd, name) as AbsolutePath);
    return read.kind === 'text' ? [read.text] : [];
  });
}

export async function detect(ports: DetectPorts, cwd: AbsolutePath): Promise<Facts> {
  const files = ports.fs.list(cwd)?.map((entry) => entry.name) ?? [];
  const pkg = readJson(ports, join(cwd, 'package.json'));
  const deps = declaredDeps(pkg);
  const installed = readJson(ports, join(cwd, 'node_modules', 'typescript', 'package.json')).version;
  const remote = await git(ports, cwd, ['remote', 'get-url', 'origin']);
  const exists = (name: string): boolean => ports.fs.kindOf(join(cwd, name) as AbsolutePath, true) !== undefined;
  return {
    defaultBranch: await defaultBranch(ports, cwd),
    packageManager: packageManagerOf(files),
    host: hostOf(remote),
    remoteHost: hostnameOf(remote),
    apiDependentTools: apiDependentTools(deps, { configSources: sourcesOf(ports, cwd, files), scripts: pkg.scripts }),
    typescriptMajor: typescriptMajorOf(installed, deps),
    zoneGlobs: zoneGlobsOf(readJson(ports, join(cwd, 'harness.config.json'))),
    commentString: await commentString(ports, cwd),
    localCommentSettings: await localCommentSettings(ports, cwd),
    hooksPath: await hooksPathOf(ports, cwd),
    existing: existingHarness({
      files,
      hasArchgateFolder: exists('.archgate'),
      deps,
      hasInstalledTypescriptEslint: exists(join('node_modules', 'typescript-eslint')),
    }),
  };
}
