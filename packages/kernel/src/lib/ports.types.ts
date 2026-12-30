import type { AbsolutePath, AssetId, EpochMilliseconds } from './brand.types.ts';

export type FsRead = { kind: 'text'; text: string } | { kind: 'missing' } | { kind: 'failed'; code: string };

export type EntryKind = 'file' | 'directory' | 'symlink' | 'other';

export interface Fs {
  read(path: AbsolutePath): FsRead;
  readBytes(path: AbsolutePath): Uint8Array | undefined;
  list(directory: AbsolutePath): readonly { name: string; kind: EntryKind }[] | undefined;
  kindOf(path: AbsolutePath, follow: boolean): EntryKind | undefined;
  realPath(path: AbsolutePath): AbsolutePath | undefined;
  readLink(path: AbsolutePath): string | undefined;
  link(target: string, path: AbsolutePath): void;
  modifiedAt(path: AbsolutePath): EpochMilliseconds | undefined;
  write(path: AbsolutePath, text: string, mode?: number): void;
  makeDirectory(path: AbsolutePath, exclusive: boolean): 'made' | 'exists';
  makeTemporaryDirectory(prefix: string): AbsolutePath;
  remove(path: AbsolutePath): void;
  rename(from: AbsolutePath, to: AbsolutePath): 'renamed' | 'exists' | 'missing';
}

export type ProcessEnvironment = Readonly<Record<string, string>> & { readonly __brand: 'ProcessEnvironment' };

export interface ProcessRequest {
  command: string;
  args: readonly string[];
  cwd: AbsolutePath;
  environment: ProcessEnvironment;
  output: 'capture' | 'inherit';
  input?: string;
  timeoutMilliseconds?: number;
  killGraceMilliseconds?: number;
}

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  milliseconds: number;
  timedOut?: boolean;
}

export interface Proc {
  run(request: ProcessRequest): Promise<ProcessResult>;
  which(tool: string, cwd: AbsolutePath): AbsolutePath | undefined;
  readonly self: readonly string[];
  readonly pid: number;
  isAlive(pid: number): boolean;
  startTime(pid: number, timeZone?: 'UTC'): string | undefined;
}

export interface Clock {
  now(): EpochMilliseconds;
  sleep(milliseconds: number): Promise<void>;
  repeat(milliseconds: number, task: () => void): () => void;
}

export interface CpuTimes {
  idle: number;
  busy: number;
}

export type InterruptSignal = 'SIGINT' | 'SIGTERM';

export interface MachineNames {
  readonly homes: readonly string[];
  readonly host: string;
  readonly user: string;
}

export interface Machine {
  readonly variables: Readonly<Record<string, string | undefined>>;
  baseEnvironment(extra?: Readonly<Record<string, string>>, omit?: (name: string) => boolean): ProcessEnvironment;
  randomId(): string;
  freeLoopbackPort(): Promise<number>;
  readonly continuousIntegration: boolean;
  readonly interactive: boolean;
  onInterrupt(handler: (signal: InterruptSignal) => void): () => void;
  readonly cores: number;
  readonly platform: string;
  readonly stateDirectory: AbsolutePath;
  readonly dataDirectory: AbsolutePath;
  readonly configDirectory: AbsolutePath;
  names(): MachineNames;
  cpuTimes(): readonly CpuTimes[];
}

export interface Assets {
  text(id: AssetId): string;
  list(prefix: string): readonly AssetId[];
}

export interface Hash {
  sha256(data: string | Uint8Array): string;
}

export interface Ports {
  fs: Fs;
  proc: Proc;
  clock: Clock;
  machine: Machine;
  assets: Assets;
  hash: Hash;
}
