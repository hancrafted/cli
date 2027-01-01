import type { FailureWatcher } from './watch-failures.types.ts';

export function watchFailures({ lostOutput, uncaught }: FailureWatcher): void {
  for (const stream of [process.stdout, process.stderr]) stream.on('error', lostOutput);
  process.on('uncaughtException', uncaught);
}
