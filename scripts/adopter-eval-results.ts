import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { excerpt } from './adopter-eval-environment.ts';
import { EXPECTED_ROWS } from './adopter-eval-suite.ts';

export interface Row {
  metadata?: { id?: string };
  success?: boolean;
  error?: string;
  response?: { output?: string };
}

interface Span {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
}

export function resultsFolder(project: string, stdout: string): string {
  const relative = /results in (\S+)/.exec(stdout)?.[1];
  if (relative === undefined) throw new Error(`evals printed no results folder: ${excerpt(stdout)}`);
  return join(project, relative);
}

export const rowsOf = (folder: string): Row[] =>
  JSON.parse(readFileSync(join(folder, 'promptfoo.json'), 'utf8')).results.results;

export function rowProblems(rows: readonly Row[]): string[] {
  const found = rows.map((row) => `${row.metadata?.id}=${row.success}:${row.response?.output}`).sort();
  const expected = Object.entries(EXPECTED_ROWS).map(([id, output]) => `${id}=true:${output}`);
  if (JSON.stringify(found) === JSON.stringify(expected)) return [];
  return [`rows ${found.join(' | ')}, expected ${expected.join(' | ')}`];
}

export function spanProblems(folder: string): string[] {
  const { spans }: { spans: Span[] } = JSON.parse(readFileSync(join(folder, 'traces.json'), 'utf8'));
  const interactions = spans.filter((span) => span.name === 'fake_cli.interaction');
  const underRun = interactions.filter((span) =>
    spans.some((run) => run.name === 'fake' && run.traceId === span.traceId && run.spanId === span.parentSpanId),
  );
  const expected = Object.keys(EXPECTED_ROWS).length;
  if (interactions.length === expected && underRun.length === expected) return [];
  return [
    `${underRun.length} of ${interactions.length} fake_cli.interaction spans sit under a run span, expected ${expected}`,
  ];
}
