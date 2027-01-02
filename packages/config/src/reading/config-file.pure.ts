import type { FsRead } from '@hancrafted/kernel';

import { parseConfig } from '../document/config-document.pure.ts';
import { linesOf } from './fault-report.pure.ts';
import type { ConfigLayer, FaultReport, PlacedFault } from './reading.types.ts';

export const CONFIG_FILE = 'hancrafted.config.yaml';

const unusable = (faults: readonly PlacedFault[]): FaultReport => ({ faults, lines: linesOf(faults) });

export const configPathOf = (named: string | undefined): string => named ?? CONFIG_FILE;

export function layerOf(file: string, content: FsRead): ConfigLayer | FaultReport {
  if (content.kind === 'missing') {
    return unusable([{ file, line: 1, key: [], foundAt: [], code: 'CONFIG_NOT_FOUND', wayOut: 'does not exist' }]);
  }
  if (content.kind === 'failed') {
    const wayOut = `cannot be read (${content.code})`;
    return unusable([{ file, line: 1, key: [], foundAt: [], code: 'CONFIG_UNREADABLE', wayOut }]);
  }
  const document = parseConfig(content.text);
  return document.kind === 'broken'
    ? unusable(
        document.mistakes.map((mistake) => ({ file, key: [], foundAt: [], code: 'CONFIG_NOT_YAML', ...mistake })),
      )
    : { values: document.values, placeOf: (key) => ({ file, line: document.lineOf(key), key }) };
}
