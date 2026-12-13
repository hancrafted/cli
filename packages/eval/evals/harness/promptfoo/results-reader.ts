import { readFileSync } from 'node:fs';
import type { RunRow, Span } from '../run-rows.types.ts';
import { rowsFromOutput } from './results-reader.pure.ts';
import { spansFromOutput } from './spans.pure.ts';

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

export const readRows = (file: string): RunRow[] => rowsFromOutput(readJson(file));

export const readSpans = (file: string): Span[] => spansFromOutput(readJson(file));
