import type { AssessResult } from './assess.types.ts';
import type { AuditResult } from './audit.types.ts';
import type { CheckResult } from './check.types.ts';
import type { ConfigErrorResult } from './config-error.types.ts';
import type { IndexResult } from './index-result.types.ts';
import type { QueryResult } from './query.types.ts';

export interface CheckResponse<TViolation = unknown> {
  command: 'check';
  modules: readonly string[];
  root: string;
  config: string;
  paths?: readonly string[];
  result: CheckResult<TViolation> | ConfigErrorResult;
}

export interface QueryResponse<TRequirements = unknown> {
  command: 'query';
  modules: readonly string[];
  intents?: true;
  path: string;
  config: string;
  result: QueryResult<TRequirements> | ConfigErrorResult;
}

export interface BatchQueryResponse<TRequirements = unknown> {
  command: 'query';
  batch: true;
  intents?: true;
  modules: readonly string[];
  paths: readonly string[];
  config: string;
  result: { results: readonly QueryResult<TRequirements>[] } | ConfigErrorResult;
}

export interface AuditResponse {
  command: 'audit';
  modules: readonly string[];
  root: string;
  config: string;
  result: AuditResult | ConfigErrorResult;
}

export interface AssessResponse {
  command: 'assess';
  modules: readonly string[];
  path: string;
  now: string;
  config: string;
  result: AssessResult | ConfigErrorResult;
}

export interface IndexResponse {
  command: 'index';
  modules: readonly string[];
  root: string;
  config: string;
  result: IndexResult | ConfigErrorResult;
}

export type MarkdownHarnessResponse<TRequirements = unknown, TViolation = unknown> =
  | CheckResponse<TViolation>
  | QueryResponse<TRequirements>
  | BatchQueryResponse<TRequirements>
  | AuditResponse
  | AssessResponse
  | IndexResponse;
