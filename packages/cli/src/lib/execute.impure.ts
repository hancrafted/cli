import type { Command, ExitCode } from '@hancrafted/kernel';

import { route, unknownCommandText, usageText } from './dispatch.pure.ts';
import type { Surroundings } from './execute.types.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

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
  if (routed.kind === 'version') {
    io.out(`${HANCRAFTED_VERSION}\n`);
    return 0;
  }
  const command = commands.find((candidate) => candidate.name === routed.name);
  if (command === undefined) {
    io.err(unknownCommandText(routed.name, commands));
    return 2;
  }
  return command.run(routed.argv, io, cwd);
}
