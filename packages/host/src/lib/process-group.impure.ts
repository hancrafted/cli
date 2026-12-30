import type { ChildProcess } from 'node:child_process';
import type { ProcessRequest } from '@hancrafted/kernel';
import type { Deadline } from './process-group.types.ts';

const DEFAULT_KILL_GRACE_MILLISECONDS = 10_000;

const LAST_OUTPUT_WAIT_MILLISECONDS = 1000;

export function signalGroup(pid: number | undefined, signal: NodeJS.Signals | 0): boolean {
  if (pid === undefined) return false;
  try {
    return process.kill(-pid, signal);
  } catch {
    return false;
  }
}

export function armDeadline(child: ChildProcess, request: ProcessRequest): Deadline | undefined {
  if (request.timeoutMilliseconds === undefined) return undefined;
  let fired = false;
  let hardKill: NodeJS.Timeout | undefined;
  let endOfOutput: NodeJS.Timeout | undefined;
  const endNow = (): void => {
    signalGroup(child.pid, 'SIGKILL');
    endOfOutput = setTimeout(() => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    }, LAST_OUTPUT_WAIT_MILLISECONDS);
  };
  const timer = setTimeout(() => {
    fired = true;
    signalGroup(child.pid, 'SIGTERM');
    hardKill = setTimeout(endNow, request.killGraceMilliseconds ?? DEFAULT_KILL_GRACE_MILLISECONDS);
  }, request.timeoutMilliseconds);
  return {
    fired: () => fired,
    clear: () => {
      clearTimeout(timer);
      clearTimeout(hardKill);
      clearTimeout(endOfOutput);
    },
  };
}
