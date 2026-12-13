import type { AbsolutePath } from '@hancrafted/kernel';
import type { DetectPorts } from './detect.types.ts';
import type { TreeState } from './tree.types.ts';

async function gitOutput(ports: DetectPorts, cwd: AbsolutePath, args: string[]): Promise<string | undefined> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  return result.code === 0 ? result.stdout : undefined;
}

export async function treeState(ports: DetectPorts, cwd: AbsolutePath): Promise<TreeState> {
  const inside = await gitOutput(ports, cwd, ['rev-parse', '--is-inside-work-tree']);
  if (inside?.trim() !== 'true') return { kind: 'folder', empty: (ports.fs.list(cwd)?.length ?? 0) === 0 };
  const status = await gitOutput(ports, cwd, ['status', '--porcelain']);
  return { kind: 'repository', clean: status === '' };
}
