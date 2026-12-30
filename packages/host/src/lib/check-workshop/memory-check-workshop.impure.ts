import type { AbsolutePath, CheckReport, CheckRun } from '@hancrafted/kernel';
import { reportOf, spoils } from './check-verdict.pure.ts';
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
        check(script) {
          scripts.push(script);
          return Promise.resolve(problem === undefined ? checkInMemory(seed, script) : reportOf([], problem));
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
