import type { AbsolutePath, EpochMilliseconds, Io, Ports } from '@hancrafted/kernel';

export type BuildLockPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'hash'>;

export interface BuildLockHolder {
  readonly pid: number;
  readonly startUtc: string | undefined;
  readonly label: string;
  readonly steps: readonly string[];
}

export interface HolderNow {
  readonly alive: boolean;
  readonly startUtc: string | undefined;
}

export interface BuildLockRequest {
  readonly ports: BuildLockPorts;
  readonly root: AbsolutePath;
  readonly io: Io;
  readonly label: string;
  readonly steps: readonly string[];
}

export type BuildLockVerdict = 'free' | 'wait' | 'take-over';

export interface Announcement {
  readonly top: number | undefined;
  readonly at: EpochMilliseconds;
}

export interface Observed {
  readonly top: number | undefined;
  readonly holder: BuildLockHolder | undefined;
  readonly verdict: BuildLockVerdict;
}
