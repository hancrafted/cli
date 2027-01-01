import type { AssessResult } from './assess.types.ts';
import type { AuditResult } from './audit.types.ts';
import type { CheckResult } from './check.types.ts';
import type { ConfigErrorResult } from './config-error.types.ts';
import type { ConfigFault } from './config-fault.types.ts';
import type { EachResponse } from './each.types.ts';
import type { IndexResult } from './index-result.types.ts';
import type { QueryResult } from './query.types.ts';
import type {
  AssessResponse,
  AuditResponse,
  BatchQueryResponse,
  CheckResponse,
  IndexResponse,
  MarkdownHarnessResponse,
  QueryResponse,
} from './response.types.ts';

export function configError(faults: readonly ConfigFault<string>[]): ConfigErrorResult {
  return { error: 'CONFIG_REJECTED', faults };
}

export function checkResponse<TViolation>(
  invocation: Pick<CheckResponse, 'modules' | 'root' | 'config' | 'paths'>,
  result: CheckResult<TViolation> | ConfigErrorResult,
): CheckResponse<TViolation> {
  const { modules, root, config, paths } = invocation;
  return { command: 'check', modules, root, config, ...(paths === undefined ? {} : { paths }), result };
}

export function queryResponse<TRequirements>(
  invocation: Pick<QueryResponse, 'modules' | 'path' | 'config' | 'intents'>,
  result: QueryResult<TRequirements> | ConfigErrorResult,
): QueryResponse<TRequirements> {
  const { modules, path, config, intents } = invocation;
  return { command: 'query', ...(intents ? { intents } : {}), modules, path, config, result };
}

export function batchQueryResponse<TRequirements>(
  invocation: Pick<BatchQueryResponse, 'modules' | 'paths' | 'config' | 'intents'>,
  result: BatchQueryResponse<TRequirements>['result'],
): BatchQueryResponse<TRequirements> {
  const { modules, paths, config, intents } = invocation;
  return { command: 'query', batch: true, ...(intents ? { intents } : {}), modules, paths, config, result };
}

export function auditResponse(
  invocation: Pick<AuditResponse, 'modules' | 'root' | 'config'>,
  result: AuditResult | ConfigErrorResult,
): AuditResponse {
  const { modules, root, config } = invocation;
  return { command: 'audit', modules, root, config, result };
}

export function assessResponse(
  invocation: Pick<AssessResponse, 'modules' | 'path' | 'now' | 'config'>,
  result: AssessResult | ConfigErrorResult,
): AssessResponse {
  const { modules, path, now, config } = invocation;
  return { command: 'assess', modules, path, now, config, result };
}

export function indexResponse(
  invocation: Pick<IndexResponse, 'modules' | 'root' | 'config'>,
  result: IndexResult | ConfigErrorResult,
): IndexResponse {
  const { modules, root, config } = invocation;
  return { command: 'index', modules, root, config, result };
}

export function eachResponse<TViolation>(
  invocation: Pick<EachResponse<TViolation>, 'each'>,
  runs: EachResponse<TViolation>['runs'],
  ungoverned: readonly string[],
): EachResponse<TViolation> {
  return { command: 'each', each: invocation.each, runs, ungoverned };
}

export function serializeResponse<TRequirements, TViolation>(
  response: MarkdownHarnessResponse<TRequirements, TViolation> | EachResponse<TViolation>,
): string {
  return `${JSON.stringify(response, null, 2)}\n`;
}
