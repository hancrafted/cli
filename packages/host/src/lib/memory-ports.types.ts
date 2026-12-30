import type { CpuTimes, MachineNames, ProcessRequest, ProcessResult } from '@hancrafted/kernel';

export interface MemoryFiles {
  write(path: string, text: string): void;
  remove(path: string): void;
}

export interface MemorySeed {
  files?: Readonly<Record<string, string>>;
  directories?: readonly string[];
  symlinks?: Readonly<Record<string, string>>;
  variables?: Readonly<Record<string, string | undefined>>;
  assets?: Readonly<Record<string, string>>;
  tools?: Readonly<Record<string, string>>;
  cores?: number;
  interactive?: boolean;
  platform?: string;
  stateDirectory?: string;
  dataDirectory?: string;
  configDirectory?: string;
  pid?: number;
  self?: readonly string[];
  isAlive?: (pid: number) => boolean;
  starts?: Readonly<Record<number, string>>;
  cpuTimes?: readonly (readonly CpuTimes[])[];
  names?: MachineNames;
  startedAt?: number;
  respond?: (request: ProcessRequest, files: MemoryFiles) => ProcessResult | Promise<ProcessResult>;
}
