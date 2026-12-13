import { NOT_GRADED_OUTCOME } from '../graders/verdict.pure.ts';
import { isRecord } from '../guards.pure.ts';
import type { AssertionRef, GraderResult, RunRow } from '../run-rows.types.ts';

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function assertionOf(value: unknown): AssertionRef | undefined {
  if (!isRecord(value)) return undefined;
  const { type, metric, weight } = value;
  return {
    ...(typeof type === 'string' ? { type } : {}),
    ...(value.value === undefined ? {} : { value: value.value }),
    ...(typeof metric === 'string' ? { metric } : {}),
    ...(typeof weight === 'number' ? { weight } : {}),
  };
}

const graderOf = (component: Record<string, unknown>): GraderResult => ({
  assertion: assertionOf(component.assertion),
  pass: component.pass === true,
  notGraded: isRecord(component.metadata) && component.metadata.outcome === NOT_GRADED_OUTCOME,
});

const gradersOf = (row: Record<string, unknown>): GraderResult[] => {
  const grading = isRecord(row.gradingResult) ? row.gradingResult : {};
  const components = Array.isArray(grading.componentResults) ? grading.componentResults : [];
  return components.filter(isRecord).map(graderOf);
};

const providerOf = (row: Record<string, unknown>): string => {
  const provider = isRecord(row.provider) ? row.provider : {};
  return String(provider.label ?? provider.id ?? 'provider');
};

function varsOf(row: Record<string, unknown>, testCase: Record<string, unknown>): Record<string, unknown> {
  if (isRecord(row.vars)) return row.vars;
  return isRecord(testCase.vars) ? testCase.vars : {};
}

const optional = <K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, string>);

const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

function rowOf(row: Record<string, unknown>): RunRow {
  const testCase = recordOf(row.testCase);
  const response = recordOf(row.response);
  return {
    provider: providerOf(row),
    ...optional('caseId', text(recordOf(testCase.metadata).id)),
    ...optional('description', text(testCase.description)),
    prompt: String(recordOf(row.prompt).raw ?? ''),
    vars: varsOf(row, testCase),
    success: row.success === true,
    output: text(response.output) ?? '',
    metadata: recordOf(response.metadata),
    ...optional('error', text(row.error)),
    ...optional('traceId', text(row.traceId)),
    graders: gradersOf(row),
  };
}

export function rowsFromOutput(saved: unknown): RunRow[] {
  const results = isRecord(saved) && isRecord(saved.results) ? saved.results.results : undefined;
  if (!Array.isArray(results)) throw new Error('not promptfoo output: no results.results list');
  return results.filter(isRecord).map(rowOf);
}
