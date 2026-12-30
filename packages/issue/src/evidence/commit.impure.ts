import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { CitedFiles } from './evidence.types.ts';

type CommitPorts = Pick<Ports, 'proc' | 'machine'>;

const git = ({ proc, machine }: CommitPorts, cwd: AbsolutePath, args: readonly string[]) => {
  const environment = machine.baseEnvironment({}, (name) => name.startsWith('GIT_'));
  return proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
};

export async function headCommit(ports: CommitPorts, cwd: AbsolutePath): Promise<string> {
  const { code, stdout, stderr } = await git(ports, cwd, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (code !== 0) throw new Error(`cannot read the commit: ${stderr.trim()}`);
  return stdout.trim();
}

interface Read {
  readonly cwd: AbsolutePath;
  readonly commit: string;
  readonly paths: readonly string[];
}

export async function filesOfCommit(ports: CommitPorts, { cwd, commit, paths }: Read): Promise<CitedFiles> {
  const files = new Map<string, string | undefined>();
  for (const path of paths) {
    const { code, stdout } = await git(ports, cwd, ['cat-file', 'blob', `${commit}:${path}`]);
    files.set(path, code === 0 ? stdout : undefined);
  }
  return files;
}
