import type { Command, Outcome } from '@hancrafted/kernel';

import { route, unknownCommandText, usageText, lostOutputText, unexpectedErrorText } from './dispatch.pure.ts';
import type { Surroundings, RunningProcess } from './execute.types.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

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
  return command.run(routed.argv, io, { cwd, root: cwd, named: {} });
}

const STOPPED: readonly Outcome[] = ['interrupted', 'terminated'];

export async function endingEveryError(running: RunningProcess, work: () => Promise<Outcome>): Promise<void> {
  const { io } = running;
  let ended: Outcome | undefined;
  let isOutputLost = false;
  const end = (outcome: Outcome): void => {
    ended = outcome;
    running.endAs(isOutputLost && !STOPPED.includes(outcome) ? 'environmentFailed' : outcome);
  };
  running.watchFailures({
    lostOutput: (error) => {
      if (isOutputLost) return;
      isOutputLost = true;
      io.err(lostOutputText(error));
      if (ended !== undefined) end(ended);
    },
    uncaught: (error) => {
      io.err(unexpectedErrorText(error));
      running.stopAs('environmentFailed');
    },
  });
  try {
    end(await work());
  } catch (error) {
    io.err(unexpectedErrorText(error));
    end('environmentFailed');
  }
}
