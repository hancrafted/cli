import type { InterruptSignal, Outcome } from '@hancrafted/kernel';

import { Stopped } from '../apply/stopped.pure.ts';
import type { Stopping } from './failure.types.ts';

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const restoredNote = (command: string): string => `The project is back as it was before ${command}.`;

async function restoreFailure(restore: () => Promise<void>, command: string): Promise<string | undefined> {
  try {
    await restore();
    return undefined;
  } catch (restoreError) {
    return (
      `Putting the project back failed too: ${messageOf(restoreError)}\n` +
      `The project may not be as it was before ${command}; check \`git status\` before you run ${command} again.`
    );
  }
}

export const OUTCOME_ON_SIGNAL: Readonly<Record<InterruptSignal, Outcome>> = {
  SIGINT: 'interrupted',
  SIGTERM: 'terminated',
};

export class Interrupted extends Error {
  readonly signal: InterruptSignal;

  constructor(signal: InterruptSignal, message: string) {
    super(message);
    this.signal = signal;
  }
}

export async function undo(
  error: unknown,
  { signal, command }: Stopping,
  restore: () => Promise<void>,
): Promise<Error> {
  const restoreFailed = await restoreFailure(restore, command);
  if (signal !== undefined) {
    const detail = restoreFailed === undefined ? ` ${restoredNote(command)}` : `\n${restoreFailed}`;
    const cause = error instanceof Stopped ? '' : `; ${messageOf(error)}`;
    return new Interrupted(signal, `stopped by ${signal}${cause}.${detail}`);
  }
  return new Error(
    `${messageOf(error)}\n${restoreFailed ?? `${restoredNote(command)} Fix the cause and run ${command} again.`}`,
  );
}
