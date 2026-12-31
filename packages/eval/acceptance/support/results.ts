import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { stringify } from 'yaml';
import type { Tree } from '../../../../tooling/acceptance/layers.ts';

export const SUITE = 'evals/skills/greeter';
export const RESULTS = join(SUITE, 'results');
export const STORE = 'evals/.promptfoo';
export const NESTED_PROJECT = 'packages/kit';

const WORKSPACE = 'stand-ins/claude.workspace';
const STORED_BEFORE = /^2026-01-0\dT08-00-00Z-[0-9a-f]{8}$/;
const NAME_OF_A_RUN = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/;
const RUN_ID_LENGTH = 8;

interface Component {
  readonly pass: boolean;
  readonly reason: string;
  readonly assertion: { readonly type: string; readonly value?: unknown };
}

interface Row {
  readonly success: boolean;
  readonly traceId?: string;
  readonly error?: string | null;
  readonly provider: { readonly label: string };
  readonly testCase: { readonly metadata: { readonly id: string } };
  readonly response?: { readonly output?: string; readonly metadata?: { readonly regradedFrom?: string } };
  readonly gradingResult?: { readonly componentResults?: readonly Component[] } | null;
}

interface Traces {
  readonly runId?: string;
  readonly spans: readonly Span[];
}

interface Span {
  readonly name: string;
  readonly spanId: string;
  readonly traceId?: string;
  readonly parentSpanId?: string;
  readonly startTime?: number;
  readonly endTime?: number;
  readonly statusCode?: number;
  readonly attributes: Readonly<Record<string, unknown>>;
}

const sorted = <T extends object>(items: readonly T[]): T[] =>
  items
    .map((item) => JSON.stringify(item))
    .toSorted()
    .map((text) => JSON.parse(text));

const yaml = (value: object): string => stringify(value, { lineWidth: 0 });

const rowsIn = (files: Tree): Row[] =>
  JSON.parse(files['promptfoo.json'] ?? '{"results":{"results":[]}}').results.results;

const graderOf = ({ pass, reason, assertion: { type, value } }: Component) => ({
  grader: typeof value === 'string' && value.startsWith('file://') ? value : type,
  passed: pass,
  reason,
});

const rowOf = ({ success, error, provider, testCase, response, gradingResult }: Row) => ({
  case: testCase.metadata.id,
  agent: provider.label,
  reply: response?.output,
  passed: success,
  ...(gradingResult?.componentResults ? { graders: gradingResult.componentResults.map(graderOf) } : { error }),
  regradedFrom: response?.metadata?.regradedFrom,
});

const STATUS = ['no status', 'ok', 'error'];

const isOneWord = (value: unknown): boolean =>
  typeof value === 'number' || typeof value === 'boolean' || (typeof value === 'string' && !/\S\s+\S/.test(value));

const hasTimes = ({ startTime = 0, endTime = 0 }: Span): boolean => startTime > 0 && endTime >= startTime;

function tree(spans: readonly Span[], isTop: (span: Span) => boolean): object[] {
  const branches = spans.filter(isTop).map((span) => {
    const below = tree(spans, ({ parentSpanId }) => parentSpanId === span.spanId);
    return {
      [span.name]: STATUS[span.statusCode ?? 0],
      ...Object.fromEntries(Object.entries(span.attributes).filter(([, value]) => !isOneWord(value))),
      ...(hasTimes(span) ? {} : { times: 'missing' }),
      ...(below.length === 0 ? {} : { below }),
    };
  });
  return sorted(branches);
}

function tracesOf({ runId, spans }: Traces, rows: readonly Row[], ownRunId: string): string {
  const known = new Set(spans.map(({ spanId }) => spanId));
  const treeOfTrace = (trace: readonly Span[]) =>
    tree(trace, ({ parentSpanId }) => parentSpanId === undefined || !known.has(parentSpanId));
  const traces = rows.map(({ traceId, testCase, provider }) => ({
    case: testCase.metadata.id,
    agent: provider.label,
    spans: treeOfTrace(spans.filter((span) => span.traceId === traceId)),
  }));
  const ofNoRow = spans.filter((span) => !rows.some(({ traceId }) => traceId === span.traceId));
  return yaml({
    run: runId === ownRunId ? 'the run of this folder' : `not the run of this folder: ${runId}`,
    traces: sorted(traces),
    ...(ofNoRow.length === 0 ? {} : { 'spans of no case': treeOfTrace(ofNoRow) }),
  });
}

function filesOf(folder: string): Tree {
  return Object.fromEntries(readdirSync(folder).map((name) => [name, readFileSync(join(folder, name), 'utf8')]));
}

function newRun(folder: string): Tree {
  const files = filesOf(folder);
  const { 'report.md': report, 'promptfoo.json': result, 'traces.json': traces } = files;
  const ownRunId = folder.slice(-RUN_ID_LENGTH);
  return {
    'files.txt': `${Object.keys(files).toSorted().join('\n')}\n`,
    ...(report === undefined ? {} : { 'report.md': report }),
    ...(result === undefined ? {} : { 'promptfoo.extract.yaml': yaml(sorted(rowsIn(files).map(rowOf))) }),
    ...(traces === undefined ? {} : { 'traces.extract.yaml': tracesOf(JSON.parse(traces), rowsIn(files), ownRunId) }),
  };
}

function runs(project: string): Tree {
  const folder = join(project, RESULTS);
  const names = existsSync(folder) ? readdirSync(folder).toSorted() : [];
  const fresh = names.filter((name) => NAME_OF_A_RUN.test(name) && !STORED_BEFORE.test(name));
  return Object.fromEntries(
    names.flatMap((name) => {
      const isNew = fresh.includes(name);
      const title = isNew ? ['new-run', 'second-new-run'][fresh.indexOf(name)] : `stored/${name}`;
      const files = isNew ? newRun(join(folder, name)) : filesOf(join(folder, name));
      return Object.entries(files).map(([file, text]) => [join(title ?? name, file), text]);
    }),
  );
}

function viewer(project: string): Tree {
  const file = join(project, STORE, 'db/promptfoo.db');
  if (!existsSync(file)) return {};
  const database = new DatabaseSync(file, { readOnly: true });
  const stored = database.prepare('SELECT id FROM evals').all().length;
  const tags = database.prepare("SELECT name || ' ' || value AS tag FROM tags").all();
  database.close();
  const line = [`${stored} run for the viewer`, ...tags.map(({ tag }) => String(tag))].join(', ');
  return stored === 0 ? {} : { [join(STORE, 'db/promptfoo.db')]: `${line}\n` };
}

function workspace(project: string): Tree {
  const record = join(project, WORKSPACE);
  if (!existsSync(record)) return {};
  const folder = readFileSync(record, 'utf8').trim();
  const place = folder.startsWith(project) ? 'inside the project' : 'outside the project';
  return { [WORKSPACE]: `${place}, ${existsSync(folder) ? 'still there' : 'removed after the run'}\n` };
}

const under = (folder: string, files: Tree): Tree =>
  Object.fromEntries(Object.entries(files).map(([path, text]) => [join(folder, path), text]));

export function observe(project: string): Tree {
  const nested = existsSync(join(project, NESTED_PROJECT, SUITE)) ? NESTED_PROJECT : '';
  const base = join(project, nested);
  return { ...under(nested, { ...runs(base), ...viewer(base) }), ...workspace(project) };
}
