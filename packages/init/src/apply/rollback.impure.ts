import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { TreeState } from '../detect/tree.types.ts';

type RollbackPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

type Restore = () => Promise<void>;

async function git(ports: RollbackPorts, cwd: AbsolutePath, args: string[]): Promise<string> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
  if (result.code !== 0) throw new Error(`git ${args.join(' ')} exited with code ${result.code ?? 'null'}`);
  return result.stdout;
}

const entries = (output: string): string[] => output.split('\0').filter((entry) => entry !== '');

const untracked = async (ports: RollbackPorts, cwd: AbsolutePath): Promise<string[]> =>
  entries(await git(ports, cwd, ['ls-files', '--others', '--directory', '-z']));

function emptyFolder(ports: RollbackPorts, cwd: AbsolutePath): Restore {
  return async () => {
    for (const entry of ports.fs.list(cwd) ?? []) ports.fs.remove(join(cwd, entry.name) as AbsolutePath);
  };
}

async function cleanRepository(ports: RollbackPorts, cwd: AbsolutePath): Promise<Restore> {
  const { fs } = ports;
  const before = new Set(await untracked(ports, cwd));
  const gitPath = (await git(ports, cwd, ['rev-parse', '--git-path', 'config'])).trim();
  const configPath = (isAbsolute(gitPath) ? gitPath : join(cwd, gitPath)) as AbsolutePath;
  const config = fs.read(configPath);
  return async () => {
    if (config.kind === 'text') fs.write(configPath, config.text);
    for (const entry of await untracked(ports, cwd)) {
      if (!before.has(entry)) fs.remove(join(cwd, entry) as AbsolutePath);
    }
    const changed = entries(await git(ports, cwd, ['diff', '--name-only', '--relative', '-z']));
    if (changed.length > 0) await git(ports, cwd, ['checkout', '--', ...changed]);
  };
}

export async function checkpoint(ports: RollbackPorts, cwd: AbsolutePath, tree: TreeState): Promise<Restore> {
  return tree.kind === 'repository' ? cleanRepository(ports, cwd) : emptyFolder(ports, cwd);
}
