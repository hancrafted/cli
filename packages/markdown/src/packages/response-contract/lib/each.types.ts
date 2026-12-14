import type { AuditResponse, CheckResponse } from './response.types.ts';

export interface EachRunResponse<TViolation = unknown> {
  root: string;
  config: string;
  exit: number;
  governsNothing?: true;
  response: CheckResponse<TViolation> | AuditResponse | null;
}

export interface EachResponse<TViolation = unknown> {
  command: 'each';
  each: string;
  runs: readonly EachRunResponse<TViolation>[];
  ungoverned: readonly string[];
}
