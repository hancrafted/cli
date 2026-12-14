import { readFileSync } from 'node:fs';
import type { RunRecord } from '../run-rows.types.ts';
import { runFromOutput } from './results-reader.pure.ts';

export const readRun = (file: string): RunRecord => runFromOutput(JSON.parse(readFileSync(file, 'utf8')));
