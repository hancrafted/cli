import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export async function headCommit(
  { proc, machine }: Pick<Ports, 'proc' | 'machine'>,
  cwd: AbsolutePath,
): Promise<string> {
  const environment = machine.baseEnvironment({}, (name) => name.startsWith('GIT_'));
  const args = ['rev-parse', '--verify', 'HEAD^{commit}'];
  const result = await proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  if (result.code === 0) return result.stdout.trim();
  throw new Error(`triage needs a commit for the isolated copy, and there is none here: ${result.stderr.trim()}`);
}
