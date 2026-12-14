import { dirname, join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';

const ports = nodePorts();

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

const AUTHOR = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

export function bashRunner(scripts: string) {
  return async (script: string, args: string[], cwd: string): Promise<RunResult> => {
    const result = await ports.proc.run({
      command: 'bash',
      args: [join(scripts, script), ...args],
      cwd: cwd as AbsolutePath,
      environment: ports.machine.baseEnvironment(AUTHOR, (name) => name.startsWith('GIT_')),
      output: 'capture',
    });
    return { code: result.code ?? -1, stdout: result.stdout, stderr: result.stderr };
  };
}

export function makeDir(prefix: string): string {
  return ports.fs.makeTemporaryDirectory(`refine-${prefix}-`);
}

export function writeTree(root: string, files: Record<string, string>): void {
  for (const [relative, content] of Object.entries(files)) {
    const target = join(root, relative) as AbsolutePath;
    ports.fs.makeDirectory(dirname(target) as AbsolutePath, false);
    ports.fs.write(target, content);
  }
}
