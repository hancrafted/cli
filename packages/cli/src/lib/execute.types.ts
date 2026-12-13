import type { AbsolutePath, Io } from '@hancrafted/kernel';

export interface Surroundings {
  readonly io: Io;
  readonly cwd: AbsolutePath;
}
