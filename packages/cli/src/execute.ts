import type { AbsolutePath, Command, ExitCode, Io } from '@hancrafted/kernel';
import { route, unknownCommandText, usageText } from './dispatch.pure.ts';

export interface Surroundings {
  readonly io: Io;
  readonly cwd: AbsolutePath;
}

export async function execute(
  argv: readonly string[],
  commands: readonly Command[],
  { io, cwd }: Surroundings,
): Promise<ExitCode> {
  const routed = route(argv);
  if (routed.kind === 'usage') {
    io.out(usageText(commands));
    return 0;
  }
  const command = commands.find((candidate) => candidate.name === routed.name);
  if (command === undefined) {
    io.err(unknownCommandText(routed.name, commands));
    return 2;
  }
  return command.run(routed.argv, io, cwd);
}
