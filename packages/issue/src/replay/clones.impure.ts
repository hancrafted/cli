import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { ReplayCase } from './replay-set.types.ts';

type GitPorts = Pick<Ports, 'proc' | 'machine' | 'fs'>;

export const cloneOf = (folder: AbsolutePath, repository: string): AbsolutePath =>
  join(folder, repository) as AbsolutePath;

async function holds({ proc, machine }: GitPorts, cwd: AbsolutePath, commit: string): Promise<boolean> {
  const environment = machine.baseEnvironment({ GIT_NO_LAZY_FETCH: '1' }, (name) => name.startsWith('GIT_'));
  const args = ['cat-file', '-e', `${commit}^{commit}`];
  const result = await proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  return result.code === 0;
}

export async function refuseMissingCommits(
  ports: GitPorts,
  folder: AbsolutePath,
  cases: readonly ReplayCase[],
): Promise<void> {
  const missing: string[] = [];
  for (const { id, repository, before, after } of cases) {
    const clone = cloneOf(folder, repository);
    if (ports.fs.kindOf(clone, true) !== 'directory') throw new Error(`there is no clone ${clone}`);
    for (const commit of [before, after]) {
      if (!(await holds(ports, clone, commit))) missing.push(`${clone} has no commit ${commit}, which ${id} needs`);
    }
  }
  if (missing.length > 0) throw new Error(missing.join('\n'));
}
