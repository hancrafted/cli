import type { ConfigFaultCode } from '../../../response-contract/lib/config-fault.types.ts';
import type {
  CheckResult,
  IntentRequirements,
  MarkdownHarnessResponse,
  QueryResult,
} from '../../../response-contract/index.ts';
import type { MODULE_SET } from '../../module-set.ts';
import type { ReportingCommand } from '../argv/argv.types.ts';
import type { Implementing } from './module-answers.types.ts';

type DeclaredModule = (typeof MODULE_SET)[number];

type Returned<TModule, TVerb extends ReportingCommand> =
  TModule extends Readonly<Record<TVerb, (...args: never[]) => infer TAnswer>> ? TAnswer : never;

type AnswerTo<TVerb extends ReportingCommand> = Returned<Implementing<DeclaredModule, TVerb>, TVerb>;

export type DeclaredRequirements = AnswerTo<'query'>[number]['requirements'];

export type DeclaredViolation = Extract<
  AnswerTo<'check'>,
  { kind: 'checked' }
>['result']['files'][number]['violations'][number];

export type DeclaredViolationCode = DeclaredViolation['violation'];

export type DeclaredFaultCode =
  | ConfigFaultCode
  | ReturnType<DeclaredModule['validateSection']>['faults'][number]['code'];

export type DeclaredQueryResult = QueryResult<DeclaredRequirements>;

export type DeclaredQueryView = QueryResult<DeclaredRequirements | IntentRequirements>;

export type DeclaredCheckResult = CheckResult<DeclaredViolation>;

export type DeclaredResponse = MarkdownHarnessResponse<DeclaredRequirements | IntentRequirements, DeclaredViolation>;
