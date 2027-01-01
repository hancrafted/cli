import type { Surroundings } from './execute.types.ts';
import type { Command, Io, Outcome } from '@hancrafted/kernel';
import { HANCRAFTED_VERSION } from './version.pure.ts';
import { route, unexpectedErrorText, unknownCommandText, usageText } from './dispatch.pure.ts';

export async function execute(
  argv: readonly string[],
  commands: readonly Command[],
  { io, cwd }: Surroundings,
): Promise<Outcome> {
  const routed = route(argv);
  if (routed.kind === 'usage') {
    io.out(usageText(commands));
    return routed.asked ? 'succeeded' : 'helpShown';
  }
  if (routed.kind === 'version') {
    io.out(`${HANCRAFTED_VERSION}\n`);
    return 'succeeded';
  }
  const command = commands.find((candidate) => candidate.name === routed.name);
  if (command === undefined) {
    io.err(unknownCommandText(routed.name, commands));
    return 'invalidCall';
  }
  return command.run(routed.argv, io, cwd);
}

export async function endingEveryError(io: Io, work: () => Promise<Outcome>): Promise<Outcome> {
  try {
    return await work();
  } catch (error) {
    io.err(unexpectedErrorText(error));
    return 'environmentFailed';
  }
}
