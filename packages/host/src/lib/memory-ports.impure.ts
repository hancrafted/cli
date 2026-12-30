import { dirname } from 'node:path';
import type { MemoryFiles, MemorySeed } from './memory-ports.types.ts';
import type {
  AbsolutePath,
  AssetId,
  Assets,
  Clock,
  Fs,
  EpochMilliseconds,
  InterruptSignal,
  Machine,
  Ports,
  Proc,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { idsUnder, unknownAsset } from './assets.pure.ts';
import { baseEnvironmentOf } from './base-environment.pure.ts';
import { continuousIntegrationOf } from './continuous-integration.pure.ts';
import { nodeHash } from './node-hash.impure.ts';
import { memoryFs, seedEntries } from './memory-fs.impure.ts';
import type { MemoryTime } from './memory-fs.types.ts';

const SILENT: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const DEFAULT_PID = 1_000;

const FIRST_FREE_PORT = 40_000;

function memoryProc(seed: MemorySeed, fs: Fs, requests: ProcessRequest[]): Proc {
  const pid = seed.pid ?? DEFAULT_PID;
  return {
    pid,
    self: seed.self ?? ['hancrafted'],
    isAlive: seed.isAlive ?? ((candidate) => candidate === pid),
    startTime: (candidate) => seed.starts?.[candidate] ?? (candidate === pid ? `memory-start-${pid}` : undefined),
    async run(request) {
      requests.push(request);
      const files: MemoryFiles = {
        write(path, text) {
          fs.makeDirectory(dirname(path) as AbsolutePath, false);
          fs.write(path as AbsolutePath, text);
        },
        remove: (path) => fs.remove(path as AbsolutePath),
      };
      return (await seed.respond?.(request, files)) ?? SILENT;
    },
    which(tool, cwd) {
      const local = `${cwd}/node_modules/.bin/${tool}`;
      return (fs.kindOf(local as AbsolutePath, false) === 'file' ? local : seed.tools?.[tool]) as
        | AbsolutePath
        | undefined;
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

function portCounter(): () => Promise<number> {
  let handedOut = 0;
  return () => {
    handedOut += 1;
    return Promise.resolve(FIRST_FREE_PORT + handedOut);
  };
}

function memoryDirectories({
  stateDirectory = '/state',
  dataDirectory = '/data',
  configDirectory = '/config',
}: MemorySeed) {
  return {
    stateDirectory: stateDirectory as AbsolutePath,
    dataDirectory: dataDirectory as AbsolutePath,
    configDirectory: configDirectory as AbsolutePath,
  };
}

function memoryMachine(seed: MemorySeed, interrupts: Set<(signal: InterruptSignal) => void>): Machine {
  const variables = seed.variables ?? {};
  const history = seed.cpuTimes ?? [[]];
  let samples = 0;
  let identifiers = 0;
  return {
    variables,
    baseEnvironment: (extra = {}, omit) => baseEnvironmentOf(variables, extra, omit),
    randomId() {
      identifiers += 1;
      return `${identifiers.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
    },
    freeLoopbackPort: portCounter(),
    continuousIntegration: continuousIntegrationOf(variables),
    interactive: seed.interactive ?? false,
    onInterrupt(handler) {
      interrupts.add(handler);
      return () => void interrupts.delete(handler);
    },
    cores: seed.cores ?? 4,
    platform: seed.platform ?? 'darwin',
    ...memoryDirectories(seed),
    names: () => seed.names ?? { homes: ['/home/octo-user'], host: 'octo-host', user: 'octo-user' },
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

export function memoryPorts(seed: MemorySeed = {}): Ports & {
  ran(): readonly ProcessRequest[];
  modeOf(path: string): number | undefined;
  interrupt(signal?: InterruptSignal): void;
} {
  const entries = seedEntries(seed);
  const requests: ProcessRequest[] = [];
  const interrupts = new Set<(signal: InterruptSignal) => void>();
  const clock = memoryClock(seed.startedAt ?? 0);
  const time: MemoryTime = { startedAt: clock.now(), now: () => clock.now() };
  const fs = memoryFs(entries, time);
  return {
    fs,
    proc: memoryProc(seed, fs, requests),
    clock,
    machine: memoryMachine(seed, interrupts),
    assets: memoryAssets(seed.assets ?? {}),
    hash: nodeHash,
    ran: () => requests,
    interrupt: (signal = 'SIGINT') => interrupts.forEach((handler) => handler(signal)),
    modeOf: (path) => {
      const entry = entries.get(path);
      return entry?.kind === 'file' ? entry.mode : undefined;
    },
  };
}
