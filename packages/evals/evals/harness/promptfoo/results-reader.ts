import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { RunRecord } from '../run-rows.types.ts';
import { runFromOutput } from './results-reader.pure.ts';

export function readRun(fs: Fs, file: AbsolutePath): RunRecord {
  const read = fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read ${file}: ${read.kind === 'failed' ? read.code : read.kind}`);
  return runFromOutput(JSON.parse(read.text));
}
