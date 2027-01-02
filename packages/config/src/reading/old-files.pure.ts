import { CONFIG_FILE } from './config-file.pure.ts';
import type { FaultReport } from './reading.types.ts';

export const OLD_FILES: readonly string[] = ['harness.config.json', 'markdown-harness.config.yaml'];

export const refusalOf = (oldFiles: readonly string[]): FaultReport => ({
  faults: [{ file: CONFIG_FILE, line: 1, key: [], foundAt: [], code: 'CONFIG_NOT_FOUND', wayOut: 'does not exist' }],
  lines: oldFiles.map((file) => `${file} is not read any more; run hancrafted init and move your settings`),
});
