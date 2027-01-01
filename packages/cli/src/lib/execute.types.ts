import type { ExitCodes } from '@hancrafted/config';
import type { FailureWatcher } from '@hancrafted/host';
import type { AbsolutePath, Command, Fs, Io, Outcome } from '@hancrafted/kernel';

import type { CallSettings } from './compose.types.ts';

export interface Surroundings {
  readonly io: Io;
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly commandsWith: (settings: CallSettings) => readonly Command[];
  readonly useExitCodes: (exitCodes: ExitCodes) => void;
}

export interface RunningProcess {
  readonly io: Io;
  readonly watchFailures: (watcher: FailureWatcher) => void;
  readonly endAs: (outcome: Outcome) => void;
  readonly stopAs: (outcome: Outcome) => void;
}
