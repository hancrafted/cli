import type { Unreadable } from '../../../foundation/read-corpus.ts';
import type { AssessResult, AuditResult, ConfigFault, IndexResult } from '../../../response-contract/index.ts';
import type { Invocation } from '../argv/argv.types.ts';
import type { DeclaredCheckResult, DeclaredQueryView } from './declared-module.types.ts';

export type Refusal = { readonly kind: 'argv-refused'; readonly reason: string };

export type Route = Refusal | { readonly kind: 'routed'; readonly invocation: Invocation };

export interface RejectedConfig {
  readonly kind: 'rejected';
  readonly faults: readonly ConfigFault<string>[];
  readonly lines?: readonly string[];
}

export type ConfigOutcome<Result> = RejectedConfig | { readonly kind: 'answered'; readonly result: Result };

interface QueryQuestion {
  readonly kind: 'query';
  readonly modules: readonly string[];
  readonly path: string;
  readonly config: string;
  readonly intents?: true;
}

export type QueryGathered = QueryQuestion &
  (
    | { readonly batch?: undefined; readonly outcome: ConfigOutcome<DeclaredQueryView> }
    | {
        readonly batch: true;
        readonly paths: readonly string[];
        readonly outcome: ConfigOutcome<readonly DeclaredQueryView[]>;
      }
  );

export interface AuditGathered {
  readonly kind: 'audit';
  readonly modules: readonly string[];
  readonly root: string;
  readonly config: string;
  readonly outcome: { readonly kind: 'no-root' } | Unreadable | ConfigOutcome<AuditResult>;
}

export interface AssessGathered {
  readonly kind: 'assess';
  readonly modules: readonly string[];
  readonly path: string;
  readonly now: string;
  readonly config: string;
  readonly outcome: ConfigOutcome<AssessResult>;
}

export interface CheckGathered {
  readonly kind: 'check';
  readonly modules: readonly string[];
  readonly root: string;
  readonly config: string;
  readonly paths?: readonly string[];
  readonly outcome:
    | { readonly kind: 'no-root' }
    | { readonly kind: 'path-refused'; readonly reason: string }
    | Unreadable
    | ConfigOutcome<DeclaredCheckResult>;
}

export interface IndexGathered {
  readonly kind: 'index';
  readonly modules: readonly string[];
  readonly root: string;
  readonly config: string;
  readonly outcome: { readonly kind: 'no-root' } | Unreadable | ConfigOutcome<IndexResult>;
}

export type CommandGathered = QueryGathered | AuditGathered | AssessGathered | CheckGathered | IndexGathered;

export type Gathered = Refusal | { readonly kind: 'help' } | CommandGathered;
