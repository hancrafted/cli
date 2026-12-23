import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';
import { isGitVariable } from '../git-environment.ts';
import { dirtySkillWarning, watchedFolders } from './dirty-skill.pure.ts';
import type { ConfiguredProvider } from './run-config.pure.ts';

type GitPorts = Pick<Ports, 'proc' | 'machine'>;

async function git(ports: GitPorts, repo: AbsolutePath, args: readonly string[]): Promise<string> {
  const result = await ports.proc.run({
    command: 'git',
    args: ['-C', repo, ...args],
    cwd: repo,
    environment: ports.machine.baseEnvironment({}, isGitVariable),
    output: 'capture',
  });
  if (result.code !== 0) throw new Error(result.stderr.trim() || `git ${args.join(' ')} exited with ${result.code}`);
  return result.stdout.trim();
}

export async function commitOf(ports: GitPorts, repo: AbsolutePath, ref: string): Promise<string> {
  try {
    return await git(ports, repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  } catch {
    throw new Error(`cannot find the ref '${ref}' in ${repo}; name a branch, tag or commit with --ref`);
  }
}

async function dirtySkillFiles(ports: GitPorts, repo: AbsolutePath, pathspec: string): Promise<string[]> {
  const changed = await git(ports, repo, ['diff', '--name-only', 'HEAD', '--', pathspec]);
  const untracked = await git(ports, repo, [
    'ls-files',
    '--full-name',
    '--others',
    '--exclude-standard',
    '--',
    pathspec,
  ]);
  return [...changed.split('\n'), ...untracked.split('\n')].filter((name) => name !== '');
}

export async function warnWhenDirty(
  { ports, io }: { ports: GitPorts; io: Io },
  repo: AbsolutePath,
  run: { skill: string; providers: readonly ConfiguredProvider[] },
): Promise<void> {
  for (const { folder, pathspec } of watchedFolders(run.skill, run.providers)) {
    const files = await dirtySkillFiles(ports, repo, pathspec);
    const warning = dirtySkillWarning(folder, files);
    if (warning !== undefined) io.err(warning);
  }
}
