import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { CitedFiles } from './evidence.types.ts';

type CommitPorts = Pick<Ports, 'proc' | 'machine'>;

const git = ({ proc, machine }: CommitPorts, cwd: AbsolutePath, args: readonly string[]) => {
  const environment = machine.baseEnvironment({}, (name) => name.startsWith('GIT_'));
  return proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
};

interface Read {
  readonly cwd: AbsolutePath;
  readonly commit: string;
  readonly paths: readonly string[];
}

export async function filesOfCommit(ports: CommitPorts, { cwd, commit, paths }: Read): Promise<CitedFiles> {
  const files = new Map<string, string | undefined>();
  for (const path of paths) {
    const { code, stdout } = await git(ports, cwd, ['cat-file', 'blob', `${commit}:${path}`]);
    if (code === null) throw new Error(`git was ended before it answered for ${path}`);
    files.set(path, code === 0 ? stdout : undefined);
  }
  return files;
}
