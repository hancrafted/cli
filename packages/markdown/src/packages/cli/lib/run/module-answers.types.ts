import type { ModuleDescriptor } from '../../../response-contract/lib/config-module.types.ts';
import type { Unreadable } from '../../../foundation/read-corpus.ts';
import type { ModuleAssess, ModuleAudit, ModuleCheck, ModuleClaim } from '../../../response-contract/index.ts';
import type { ReportingCommand } from '../argv/argv.types.ts';

export type QueryAnswer<TRequirements = unknown> = readonly ModuleClaim<TRequirements>[];

export type AuditAnswer = ModuleAudit | Unreadable;

export type AssessAnswer = ModuleAssess | undefined;

export type CheckAnswer<TViolation = unknown> =
  | { readonly kind: 'checked'; readonly result: ModuleCheck<TViolation> }
  | Unreadable;

export type PinnedModule = ModuleDescriptor<unknown, QueryAnswer, AuditAnswer, AssessAnswer, CheckAnswer>;

export interface ModuleAnswer<TAnswer> {
  readonly module: string;
  readonly answer: TAnswer;
}

export type Implementing<TModule, TVerb extends ReportingCommand> = TModule extends unknown
  ? TVerb extends keyof TModule
    ? TModule & { readonly [K in TVerb]-?: NonNullable<TModule[K]> }
    : never
  : never;
