import { NOT_GRADED_OUTCOME } from '../graders/verdict.pure.ts';
import { isRecord } from '../guards.pure.ts';
import type { GraderResult, Outcome, RunRecord, RunRow, Span } from '../run-rows.types.ts';
import { spansFromOutput } from './spans.pure.ts';

type Vars = Readonly<Record<string, unknown>>;

const FILE_PREFIX = 'file://';
const VAR_REFERENCE = /^\{\{\s*(\w+)\s*\}\}$/;
const IN_GRADER_FOLDER = /(?:^|\/)graders\/[^/]+\/([^/]+)\/./;

const fileGraderName = (file: string): string =>
  IN_GRADER_FOLDER.exec(file)?.[1] ?? (file.split('/').at(-1) ?? file).replace(/\.[^.]+$/, '');

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const fileValue = (value: unknown, vars: Vars): string | undefined => {
  const named = typeof value === 'string' ? VAR_REFERENCE.exec(value)?.[1] : undefined;
  const resolved = named === undefined ? value : vars[named];
  return typeof resolved === 'string' && resolved.startsWith(FILE_PREFIX) ? resolved : undefined;
};

function nameOf(assertion: unknown, vars: Vars): string {
  if (!isRecord(assertion)) return 'assertion';
  const { type, value, metric } = assertion;
  if (typeof metric === 'string') return metric;
  const file = fileValue(value, vars);
  if (file !== undefined) return fileGraderName(file);
  return typeof type === 'string' ? type : 'assertion';
}

function outcomeOf(component: Record<string, unknown>): Outcome {
  if (component.pass !== true) return 'fail';
  return isRecord(component.metadata) && component.metadata.outcome === NOT_GRADED_OUTCOME ? 'not-graded' : 'pass';
}

const graderOf = (component: Record<string, unknown>, vars: Vars): GraderResult => ({
  name: nameOf(component.assertion, vars),
  outcome: outcomeOf(component),
  informational: isRecord(component.assertion) && component.assertion.weight === 0,
});

const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

function componentsOf(row: Record<string, unknown>): Record<string, unknown>[] {
  const components = recordOf(row.gradingResult).componentResults;
  return Array.isArray(components) ? components.filter(isRecord) : [];
}

function gradersOf(row: Record<string, unknown>, testCase: Record<string, unknown>): GraderResult[] {
  const vars = recordOf(testCase.vars);
  return componentsOf(row).map((component) => graderOf(component, vars));
}

const providerOf = (row: Record<string, unknown>): string => {
  const provider = recordOf(row.provider);
  return text(provider.label) ?? text(provider.id) ?? 'provider';
};

const optional = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, V>);

export const PROMPTFOO_FAILURE_ERROR = 2;

const THROWN_BY_CODE_GRADER = 'Custom function threw error: ';
const CODE_GRADER_TYPES = ['javascript', 'not-javascript'];

const judgeFailed = (component: Record<string, unknown>): boolean => recordOf(component.metadata).graderError === true;

const codeGraderThrew = ({ pass, reason, assertion }: Record<string, unknown>): boolean =>
  pass === false &&
  CODE_GRADER_TYPES.some((type) => type === recordOf(assertion).type) &&
  text(reason)?.startsWith(THROWN_BY_CODE_GRADER) === true;

const graderBroke = (row: Record<string, unknown>): boolean =>
  componentsOf(row).some((component) => judgeFailed(component) || codeGraderThrew(component));

const isErrored = (row: Record<string, unknown>): boolean =>
  row.failureReason === PROMPTFOO_FAILURE_ERROR || graderBroke(row);

function rowOf(row: Record<string, unknown>): RunRow {
  const testCase = recordOf(row.testCase);
  const response = recordOf(row.response);
  return {
    provider: providerOf(row),
    ...optional('caseId', text(recordOf(testCase.metadata).id)),
    ...optional('description', text(testCase.description)),
    ...optional('prompt', isRecord(row.prompt) ? String(row.prompt.raw) : undefined),
    ...optional('vars', isRecord(row.vars) ? row.vars : undefined),
    success: row.success === true,
    ...optional('errored', isErrored(row) ? true : undefined),
    output: text(response.output) ?? '',
    metadata: recordOf(response.metadata),
    ...optional('error', row.failureReason === PROMPTFOO_FAILURE_ERROR ? text(row.error) : undefined),
    ...optional('traceId', text(row.traceId)),
    graders: gradersOf(row, testCase),
  };
}

function rowsFromOutput(saved: unknown): RunRow[] {
  const results = isRecord(saved) && isRecord(saved.results) ? saved.results.results : undefined;
  if (!Array.isArray(results)) throw new Error('not promptfoo output: no results.results list');
  return results.filter(isRecord).map(rowOf);
}

export function runFromOutput(saved: unknown): RunRecord {
  let spans: Span[] | undefined;
  return {
    rows: rowsFromOutput(saved),
    get spans() {
      spans ??= spansFromOutput(saved);
      return spans;
    },
  };
}
