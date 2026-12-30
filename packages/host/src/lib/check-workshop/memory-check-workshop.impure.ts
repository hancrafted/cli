import type { AbsolutePath, CheckReport, CheckRun } from '@hancrafted/kernel';
import { CLOSED, NO_TIME_LEFT, reportOf, spoils } from './check-verdict.pure.ts';
import type { MemoryCheckSeed, MemoryCheckWorkshop, MemoryPreparation } from './memory-check-workshop.types.ts';

const HARMLESS: CheckRun = { exitCode: 0, output: '', milliseconds: 0, timedOut: false, refusals: [] };

function checkInMemory({ run }: MemoryCheckSeed, script: string): CheckReport {
  const first = { ...HARMLESS, ...run?.(script, 1) };
  return reportOf(spoils(first) ? [first] : [first, { ...HARMLESS, ...run?.(script, 2) }]);
}

export function memoryCheckWorkshop(seed: MemoryCheckSeed = {}): MemoryCheckWorkshop {
  const preparations: MemoryPreparation[] = [];
  const scripts: string[] = [];
  const open = new Set<MemoryPreparation>();
  return {
    prepare(place, commands) {
      const preparation = { place, commands };
      const problem = seed.problem?.(commands);
      const preparedCopy = `/prepared-${preparations.push(preparation)}` as AbsolutePath;
      open.add(preparation);
      return Promise.resolve({
        place: { kind: 'isolated', ...place, preparedCopy },
        ...(problem === undefined ? {} : { problem }),
        async check(script, { milliseconds } = { milliseconds: Number.POSITIVE_INFINITY }) {
          if (!open.has(preparation)) throw new Error(CLOSED);
          scripts.push(script);
          if (problem !== undefined) return reportOf([], problem);
          return milliseconds > 0 ? checkInMemory(seed, script) : reportOf([], NO_TIME_LEFT);
        },
        close() {
          open.delete(preparation);
          return Promise.resolve();
        },
      });
    },
    preparations: () => preparations,
    scripts: () => scripts,
    openPreparations: () => open.size,
  };
}
