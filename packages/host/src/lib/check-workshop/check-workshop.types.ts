import type { CheckRun, Ports, ProcessEnvironment } from '@hancrafted/kernel';
import type { CommandLine, CopyOrigin, IsolatedCopy, ProfilePaths } from '../isolation/isolation.types.ts';

export type CheckWorkshopPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'clock'>;

export interface CheckWorkshopSettings {
  readonly logProgram?: string;
  readonly runLimitMilliseconds?: number;
  readonly prepareLimitMilliseconds?: number;
}

export interface CheckProfilePaths extends Pick<ProfilePaths, 'home' | 'root' | 'sources'> {
  readonly accountHome: string;
}

export interface Workbench {
  readonly ports: CheckWorkshopPorts;
  readonly settings: Required<CheckWorkshopSettings>;
  readonly origin: CopyOrigin;
  readonly accountHome: string;
  readonly prepared: IsolatedCopy;
}

export interface RefusalWatch {
  refusals(): readonly string[];
  isNamed(): boolean;
  stop(): void;
}

export interface RefusalLog {
  isReading(): boolean;
  watch(tag: string): RefusalWatch;
  complaint(): string;
  close(): void;
}

export type RefusalSight =
  | { readonly kind: 'clear'; readonly log: RefusalLog }
  | { readonly kind: 'blind'; readonly reason: string };

export interface RefusalWitness {
  look(): Promise<RefusalSight>;
  newTag(): string;
  showsOwnRefusal(log: RefusalLog, waitMilliseconds: number): Promise<boolean>;
  close(): void;
}

export interface ScriptStart extends CommandLine {
  readonly cwd: string;
  readonly environment: ProcessEnvironment;
  readonly limitMilliseconds: number;
}

export type ScriptEnd = Pick<CheckRun, 'exitCode' | 'timedOut' | 'milliseconds'>;

export interface ScriptProcess {
  readonly ended: Promise<ScriptEnd>;
  output(): Promise<string>;
}

export interface TaggedScript {
  readonly script: string;
  readonly tag: string;
}

export interface GivenRun {
  readonly witness: RefusalWitness;
  readonly log: RefusalLog;
  readonly script: string;
  readonly earliestStart: number;
}

export interface Attempt {
  readonly run?: CheckRun;
  readonly endedAt: number;
  readonly unseen?: string;
}
