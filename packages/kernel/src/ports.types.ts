import type { AbsolutePath, EpochMilliseconds } from './brand.types.ts';

export type FsRead = { kind: 'text'; text: string } | { kind: 'missing' } | { kind: 'failed'; code: string };

export type EntryKind = 'file' | 'directory' | 'symlink' | 'other';

export interface Fs {
  read(path: AbsolutePath): FsRead;
  list(directory: AbsolutePath): readonly { name: string; kind: EntryKind }[] | undefined;
  kindOf(path: AbsolutePath, follow: boolean): EntryKind | undefined;
  makeDirectory(path: AbsolutePath, exclusive: boolean): 'made' | 'exists';
  makeTemporaryDirectory(prefix: string): AbsolutePath;
  remove(path: AbsolutePath): void;
}

export type ProcessEnvironment = Readonly<Record<string, string>> & { readonly __brand: 'ProcessEnvironment' };

export interface ProcessRequest {
  command: string;
  args: readonly string[];
  cwd: AbsolutePath;
  environment: ProcessEnvironment;
  output: 'capture' | 'inherit';
  input?: string;
}

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  milliseconds: number;
}

export interface Proc {
  run(request: ProcessRequest): Promise<ProcessResult>;
  which(tool: string, cwd: AbsolutePath): AbsolutePath | undefined;
}

export interface Clock {
  now(): EpochMilliseconds;
  sleep(milliseconds: number): Promise<void>;
}

export interface CpuTimes {
  idle: number;
  busy: number;
}

export interface Machine {
  readonly variables: Readonly<Record<string, string | undefined>>;
  baseEnvironment(extra?: Readonly<Record<string, string>>): ProcessEnvironment;
  readonly cores: number;
  cpuTimes(): readonly CpuTimes[];
}

export interface Ports {
  fs: Fs;
  proc: Proc;
  clock: Clock;
  machine: Machine;
}
