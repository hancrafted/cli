import type {
  AbsolutePath,
  Clock,
  CpuTimes,
  EpochMilliseconds,
  Machine,
  Ports,
  Proc,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { baseEnvironmentOf } from './base-environment.pure.ts';
import { memoryFs, place, seedEntries, type Entry } from './memory-fs.ts';

export interface MemoryFiles {
  write(path: string, text: string): void;
}

export interface MemorySeed {
  files?: Readonly<Record<string, string>>;
  directories?: readonly string[];
  symlinks?: Readonly<Record<string, string>>;
  variables?: Readonly<Record<string, string | undefined>>;
  tools?: Readonly<Record<string, string>>;
  cores?: number;
  cpuTimes?: readonly (readonly CpuTimes[])[];
  startedAt?: number;
  respond?: (request: ProcessRequest, files: MemoryFiles) => ProcessResult | Promise<ProcessResult>;
}

const SILENT: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

function memoryProc(seed: MemorySeed, entries: Map<string, Entry>, requests: ProcessRequest[]): Proc {
  return {
    async run(request) {
      requests.push(request);
      const files = { write: (path: string, text: string) => place(entries, path, { kind: 'file', text }) };
      return (await seed.respond?.(request, files)) ?? SILENT;
    },
    which(tool, cwd) {
      const local = `${cwd}/node_modules/.bin/${tool}`;
      return (entries.get(local)?.kind === 'file' ? local : seed.tools?.[tool]) as AbsolutePath | undefined;
    },
  };
}

function memoryClock(startedAt: number): Clock {
  let now = startedAt;
  return {
    now: () => now as EpochMilliseconds,
    sleep(milliseconds) {
      now += milliseconds;
      return Promise.resolve();
    },
  };
}

function memoryMachine(seed: MemorySeed): Machine {
  const variables = seed.variables ?? {};
  const history = seed.cpuTimes ?? [[]];
  let samples = 0;
  return {
    variables,
    baseEnvironment: (extra = {}) => baseEnvironmentOf(variables, extra),
    cores: seed.cores ?? 4,
    cpuTimes() {
      const sample = history[Math.min(samples, history.length - 1)] ?? [];
      samples += 1;
      return sample;
    },
  };
}

export function memoryPorts(seed: MemorySeed = {}): Ports & { ran(): readonly ProcessRequest[] } {
  const entries = seedEntries(seed);
  const requests: ProcessRequest[] = [];
  return {
    fs: memoryFs(entries),
    proc: memoryProc(seed, entries, requests),
    clock: memoryClock(seed.startedAt ?? 0),
    machine: memoryMachine(seed),
    ran: () => requests,
  };
}
