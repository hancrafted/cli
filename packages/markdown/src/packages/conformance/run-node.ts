import { spawnSync } from 'node:child_process';

export interface HostRun {
  stdout: string;
  stderr: string;
  code: number | null;
}

export function runNode(argv: readonly string[], cwd: string): HostRun {
  const child = spawnSync(process.execPath, [...argv], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error !== undefined) return { stdout: '', stderr: child.error.message, code: null };
  return { stdout: child.stdout, stderr: child.stderr, code: child.status };
}
