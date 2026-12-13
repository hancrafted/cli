import type { ExitCode } from '@hancrafted/kernel';
import type { Session } from '../command/session.types.ts';

const ARCHGATE = 'archgate';

const exitCodeOf = (code: number | null): ExitCode => (code === 0 ? 0 : code === 1 ? 1 : 3);

export async function runArchgate(base: string | undefined, { ports, cwd, io }: Session): Promise<ExitCode> {
  const tool = ports.proc.which(ARCHGATE, cwd);
  if (tool === undefined) {
    io.err(`adr: ${ARCHGATE} is not installed (looked in node_modules/.bin and on PATH)\n`);
    return 3;
  }
  const args = base === undefined ? ['check'] : ['check', '--base', base];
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
