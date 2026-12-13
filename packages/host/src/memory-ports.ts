import type {
  AbsolutePath,
  AssetId,
  Assets,
  Clock,
  CpuTimes,
  EpochMilliseconds,
  Machine,
  Ports,
  Proc,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { idsUnder, unknownAsset } from './assets.pure.ts';
import { baseEnvironmentOf } from './base-environment.pure.ts';
import { continuousIntegrationOf } from './continuous-integration.pure.ts';
import { memoryFs, place, seedEntries, type Entry, type MemoryTime } from './memory-fs.ts';

export interface MemoryFiles {
  write(path: string, text: string): void;
}

export interface MemorySeed {
  files?: Readonly<Record<string, string>>;
  directories?: readonly string[];
  symlinks?: Readonly<Record<string, string>>;
  variables?: Readonly<Record<string, string | undefined>>;
  assets?: Readonly<Record<string, string>>;
  tools?: Readonly<Record<string, string>>;
  cores?: number;
  platform?: string;
  stateDirectory?: string;
  pid?: number;
  isAlive?: (pid: number) => boolean;
  starts?: Readonly<Record<number, string>>;
  cpuTimes?: readonly (readonly CpuTimes[])[];
  startedAt?: number;
  respond?: (request: ProcessRequest, files: MemoryFiles) => ProcessResult | Promise<ProcessResult>;
}

const SILENT: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const DEFAULT_PID = 1_000;

function memoryProc(seed: MemorySeed, entries: Map<string, Entry>, requests: ProcessRequest[]): Proc {
  const pid = seed.pid ?? DEFAULT_PID;
  return {
    pid,
    isAlive: seed.isAlive ?? ((candidate) => candidate === pid),
    startTime: (candidate) => seed.starts?.[candidate] ?? (candidate === pid ? `memory-start-${pid}` : undefined),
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

interface Ticker {
  readonly period: number;
  readonly task: () => void;
  due: number;
}

function memoryClock(startedAt: number): Clock {
  let now = startedAt;
  const tickers = new Set<Ticker>();
  const nextDue = (limit: number): Ticker | undefined =>
    [...tickers].filter((ticker) => ticker.due <= limit).sort((left, right) => left.due - right.due)[0];
  function advanceTo(target: number): void {
    for (let ticker = nextDue(target); ticker !== undefined; ticker = nextDue(target)) {
      now = ticker.due;
      ticker.due += ticker.period;
      ticker.task();
    }
    now = target;
  }
  return {
    now: () => now as EpochMilliseconds,
    sleep(milliseconds) {
      advanceTo(now + milliseconds);
      return Promise.resolve();
    },
    repeat(milliseconds, task) {
      const ticker: Ticker = { period: milliseconds, task, due: now + milliseconds };
      tickers.add(ticker);
      return () => tickers.delete(ticker);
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
    continuousIntegration: continuousIntegrationOf(variables),
    cores: seed.cores ?? 4,
    platform: seed.platform ?? 'darwin',
    stateDirectory: (seed.stateDirectory ?? '/state') as AbsolutePath,
    cpuTimes() {
      const sample = history[Math.min(samples, history.length - 1)] ?? [];
      samples += 1;
      return sample;
    },
  };
}

function memoryAssets(table: Readonly<Record<string, string>>): Assets {
  return {
    text(id: AssetId) {
      if (!Object.hasOwn(table, id)) throw unknownAsset(id);
      return table[id];
    },
    list: (prefix) => idsUnder(Object.keys(table), prefix),
  };
}

export function memoryPorts(
  seed: MemorySeed = {},
): Ports & { ran(): readonly ProcessRequest[]; modeOf(path: string): number | undefined } {
  const entries = seedEntries(seed);
  const requests: ProcessRequest[] = [];
  const clock = memoryClock(seed.startedAt ?? 0);
  const time: MemoryTime = { startedAt: clock.now(), now: () => clock.now() };
  return {
    fs: memoryFs(entries, time),
    proc: memoryProc(seed, entries, requests),
    clock,
    machine: memoryMachine(seed),
    assets: memoryAssets(seed.assets ?? {}),
    ran: () => requests,
    modeOf: (path) => {
      const entry = entries.get(path);
      return entry?.kind === 'file' ? entry.mode : undefined;
    },
  };
}
