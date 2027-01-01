import type { FailureWatcher } from '@hancrafted/host';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';

export interface Surroundings {
  readonly io: Io;
  readonly cwd: AbsolutePath;
}

export interface RunningProcess {
  readonly io: Io;
  readonly watchFailures: (watcher: FailureWatcher) => void;
  readonly endAs: (outcome: Outcome) => void;
  readonly stopAs: (outcome: Outcome) => void;
}
