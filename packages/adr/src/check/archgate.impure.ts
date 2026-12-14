import { posix } from 'node:path';
import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';
import type { Session } from '../command/session.types.ts';

const ARCHGATE = 'archgate';
const BASE_THAT_NEVER_RESOLVES = 'refs/hancrafted/no-base';

const exitCodeOf = (code: number | null): ExitCode => (code === 0 ? 0 : code === 1 ? 1 : 3);

export async function runArchgate(base: string | undefined, { ports, cwd, io }: Session): Promise<ExitCode> {
  const tool = ports.proc.which(ARCHGATE, cwd);
  if (tool === undefined) {
    io.err(`adr: ${ARCHGATE} is not installed (looked in node_modules/.bin and on PATH)\n`);
    return 3;
  }
  if (ports.fs.kindOf(posix.join(cwd, '.archgate') as AbsolutePath, false) === undefined) {
    io.err(
      `adr: no .archgate folder in ${cwd}; run 'hancrafted init' to set up a project, or 'hancrafted adr sync' to add the shipped ADRs to this one\n`,
    );
    return 3;
  }
  const args = ['check', '--base', base ?? BASE_THAT_NEVER_RESOLVES];
  const result = await ports.proc.run({
    command: tool,
    args,
    cwd,
    environment: ports.machine.baseEnvironment(),
    output: 'capture',
  });
  io.out(result.stdout);
  io.err(result.stderr);
  return exitCodeOf(result.code);
}
