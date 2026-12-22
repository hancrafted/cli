import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const SIGNING_PLATFORM = 'darwin';

export function signCommands(platform: string, binary: string): string[][] {
  if (platform !== SIGNING_PLATFORM) return [];
  return [['codesign', '--force', '--sign', '-', binary], ...verifyCommands(platform, binary)];
}

export function verifyCommands(platform: string, binary: string): string[][] {
  if (platform !== SIGNING_PLATFORM) return [];
  return [['codesign', '--verify', '--strict', binary]];
}

export function commandProblems(commands: readonly string[][]): string[] {
  for (const [command = '', ...args] of commands) {
    const result = spawnSync(command, args, { encoding: 'utf8' });
    if (result.status === 0) continue;
    const reason = result.error?.message ?? result.stderr.trim();
    return [`${[command, ...args].join(' ')}: exit ${result.status}: ${reason}`];
  }
  return [];
}

function main(): void {
  const binary = resolve(process.argv[2] ?? 'dist/hancrafted');
  const problems = commandProblems(signCommands(process.platform, binary));
  for (const problem of problems) console.error(`sign binary: ${problem}`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

if (import.meta.main) main();
