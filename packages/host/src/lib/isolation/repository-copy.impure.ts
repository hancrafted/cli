import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import type { IsolationPorts, SourceRepository } from './isolation.types.ts';

interface Command {
  readonly cwd: AbsolutePath;
  readonly commandLine: readonly string[];
}

const at = (folder: string, ...names: string[]): AbsolutePath => join(folder, ...names) as AbsolutePath;

const COPY_SETTINGS = [
  ['user.name', 'isolated agent'],
  ['user.email', 'agent@isolated.invalid'],
  ['commit.gpgsign', 'false'],
  ['core.hooksPath', '.git/hooks'],
  ['core.excludesFile', '/dev/null'],
  ['core.attributesFile', '/dev/null'],
] as const;

async function execute(ports: IsolationPorts, { cwd, commandLine }: Command): Promise<string> {
  const [command = '', ...args] = commandLine;
  const environment = ports.machine.baseEnvironment(
    { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    (name) => name.startsWith('GIT_'),
  );
  const result = await ports.proc.run({ command, args, cwd, environment, output: 'capture' });
  if (result.code !== 0) {
    throw new Error(`cannot isolate: ${commandLine.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

const realOrSame = (ports: IsolationPorts, path: string): AbsolutePath =>
  ports.fs.realPath(path as AbsolutePath) ?? (path as AbsolutePath);

export async function sourceRepository(
  ports: IsolationPorts,
  repository: AbsolutePath,
  commit: string,
): Promise<SourceRepository> {
  const git = (...args: string[]) => execute(ports, { cwd: repository, commandLine: ['git', ...args] });
  const resolved = await git('rev-parse', '--verify', '--end-of-options', `${commit}^{commit}`);
  const common = await git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const worktrees = await git('worktree', 'list', '--porcelain');
  const checkouts = worktrees
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length));
  const gitDirectory = realOrSame(ports, common.trim());
  const locations = [repository, gitDirectory, ...checkouts].map((path) => realOrSame(ports, path));
  return { gitDirectory, commit: resolved.trim(), locations: [...new Set(locations)] };
}

export async function copyCommit(ports: IsolationPorts, source: SourceRepository, base: AbsolutePath): Promise<void> {
  const root = at(base, 'copy');
  const tarball = at(base, 'commit.tar');
  ports.fs.makeDirectory(root, true);
  const run = (cwd: AbsolutePath, ...commandLine: string[]) => execute(ports, { cwd, commandLine });
  const archive = ['archive', '--format=tar', `--output=${tarball}`, source.commit];
  await run(base, 'git', `--git-dir=${source.gitDirectory}`, ...archive);
  await run(root, 'tar', '-xf', tarball);
  ports.fs.remove(tarball);
  await run(root, 'git', 'init', '--quiet', '--template=', '--initial-branch=main');
  for (const [key, value] of COPY_SETTINGS) await run(root, 'git', 'config', key, value);
  await run(root, 'git', 'add', '--all', '--force');
  await run(root, 'git', 'commit', '--quiet', '--allow-empty', '--message=copy');
}
