import type { InterruptSignal, Io, Machine, Outcome } from '@hancrafted/kernel';

const OUTCOME_ON_SIGNAL: Readonly<Record<InterruptSignal, Outcome>> = { SIGINT: 'interrupted', SIGTERM: 'terminated' };

interface Surroundings {
  readonly machine: Pick<Machine, 'onInterrupt'>;
  readonly io: Pick<Io, 'err'>;
  readonly cleanUp: () => void;
}

export interface Ending {
  readonly outcome: Outcome;
  readonly problem: string;
}

export async function endingWith(
  { machine, io, cleanUp }: Surroundings,
  work: () => Promise<Ending>,
): Promise<Outcome> {
  let stoppedAs: Outcome | undefined;
  const stop = machine.onInterrupt((signal) => {
    stoppedAs = OUTCOME_ON_SIGNAL[signal];
    cleanUp();
    stop();
  });
  try {
    const { outcome, problem } = await work();
    if (stoppedAs !== undefined) return stoppedAs;
    if (problem !== '') io.err(problem);
    return outcome;
  } catch (error) {
    if (stoppedAs === undefined) throw error;
    io.err(`${error instanceof Error ? error.message : String(error)}\n`);
    return stoppedAs;
  } finally {
    stop();
    cleanUp();
  }
}
