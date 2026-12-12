import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
import { compose } from './compose.ts';
import { route, unknownCommandText, usageText } from './dispatch.pure.ts';

export async function execute(argv: readonly string[], io: Io, cwd: AbsolutePath): Promise<ExitCode> {
  const commands = compose();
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
