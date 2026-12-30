import type { CheckRun, Ports, ProcessEnvironment } from '@hancrafted/kernel';
import type { CommandLine, CopyOrigin, IsolatedCopy, ProfilePaths } from '../isolation/isolation.types.ts';

export type CheckWorkshopPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'clock'>;

export interface CheckWorkshopSettings {
  readonly logProgram?: string;
  readonly rowProgram?: string;
  readonly runLimitMilliseconds?: number;
  readonly prepareLimitMilliseconds?: number;
}

export interface CheckProfilePaths extends Pick<ProfilePaths, 'home' | 'root' | 'sources'> {
  readonly accountHome: string;
  readonly askedByUs: readonly string[];
}

export interface Workbench {
  readonly ports: CheckWorkshopPorts;
  readonly settings: Required<CheckWorkshopSettings>;
  readonly origin: CopyOrigin;
  readonly accountHome: string;
  readonly prepared: IsolatedCopy;
  readonly markers: RefusalWatch[];
}

export interface RefusalWatch {
  refusals(askedByUs: readonly string[]): readonly string[];
  isUnclear(askedByUs: readonly string[]): boolean;
  isNamed(): boolean;
  askedPaths(): readonly string[];
  stop(): void;
}

export interface RefusalLog {
  isReading(): boolean;
  watch(tag: string): RefusalWatch;
  follow(listener: (message: string) => void): void;
  complaint(): string;
  close(): void;
}

export interface RowMark {
  readonly number: number;
  readonly time: number;
}

export interface RowSight {
  readonly marks: readonly RowMark[];
  readonly seen: ReadonlySet<number>;
}

export interface Span {
  readonly from: number;
  readonly to: number;
}

export interface RowWatch {
  isUnbroken(span: Span): boolean;
  stop(): void;
}

export interface CompanionStart extends CommandLine {
  readonly cwd?: string;
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly onLine: (line: string) => void;
}

export interface Companion {
  readonly pid: number | undefined;
  isRunning(): boolean;
  complaint(): string;
  end(): void;
}

export interface RowStart extends CommandLine {
  readonly cwd: string;
  readonly environment: ProcessEnvironment;
  readonly tag: string;
}

export interface RefusalRow {
  isRunning(): boolean;
  watch(): RowWatch;
  complaint(): string;
  close(): void;
}

export interface OpenEyes {
  readonly log: RefusalLog;
  readonly row: RefusalRow;
}

export type RefusalSight =
  | ({ readonly kind: 'clear' } & OpenEyes)
  | { readonly kind: 'blind'; readonly reason: string };

export interface MarkerGiven {
  readonly tag: string;
  readonly waitMilliseconds: number;
}

export interface RefusalWitness {
  look(): Promise<RefusalSight>;
  newTag(): string;
  showsOwnRefusal(log: RefusalLog, waitMilliseconds: number): Promise<boolean>;
  showsWholeRow(eyes: OpenEyes, watch: RowWatch, span: Span): Promise<boolean>;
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

export interface CheckGiven {
  readonly script: string;
  readonly deadline: number;
  readonly runs: CheckRun[];
}

export interface GivenRun extends Pick<CheckGiven, 'script' | 'deadline'> {
  readonly witness: RefusalWitness;
  readonly eyes: OpenEyes;
  readonly earliestStart: number;
}

export interface Attempt {
  readonly run?: CheckRun;
  readonly endedAt: number;
  readonly unseen?: string;
}
