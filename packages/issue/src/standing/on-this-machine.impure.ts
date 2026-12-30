import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { projectOf } from '../record/project.pure.ts';
import { barText } from './in-ledger.pure.ts';
import { ledgerOf } from './ledger.impure.ts';
import { readMeasured } from './read-measured.impure.ts';
import type { OnThisMachine } from './standing.types.ts';

interface Given {
  readonly ports: Pick<Ports, 'fs' | 'hash' | 'machine' | 'assets' | 'clock'>;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
}

export function onThisMachine({ ports, config, cwd }: Given): OnThisMachine {
  const bars = Object.entries(config.parts).flatMap(([part, { bar }]) =>
    bar === undefined ? [] : [[part, ports.hash.sha256(barText(bar))] as const],
  );
  return {
    ...readMeasured({ ports, config, cwd }),
    bars: Object.fromEntries(bars),
    ledger: ledgerOf(ports, projectOf(config, cwd)),
    now: () => new Date(ports.clock.now()).toISOString(),
  };
}
