import type { ConfigFault } from '../../../response-contract/index.ts';
import {
  assessResponse,
  auditResponse,
  batchQueryResponse,
  checkResponse,
  configError,
  indexResponse,
  isConfigError,
  queryResponse,
  serializeResponse,
} from '../../../response-contract/index.ts';
import type { ModuleCommands } from '../argv/argv.types.ts';
import { parseArgv } from '../argv/parse-argv.pure.ts';
import { HELP, USAGE, usageRefusal } from '../argv/usage.pure.ts';
import type { DeclaredResponse } from './declared-module.types.ts';
import { CANNOT_REPORT, CORPUS_IS_WRONG, NOTHING_WRONG } from './exit-codes.pure.ts';
import type { ExitCode } from './exit-codes.types.ts';
import { findingSentences, refusalSentences } from './refusal-sentence.pure.ts';
import type {
  AssessGathered,
  AuditGathered,
  CheckGathered,
  CommandGathered,
  ConfigOutcome,
  Gathered,
  IndexGathered,
  QueryGathered,
  Route,
} from './termination.types.ts';
import { unreadableGovernedFile } from './unreadable-file.pure.ts';

interface Termination {
  stdout: string;
  stderr: string;
  code: ExitCode;
}

function cannotReport(stderr: string): Termination {
  return { stdout: '', stderr, code: CANNOT_REPORT };
}

const USAGE_ERROR: Termination = cannotReport(USAGE);
const HELP_ANSWER: Termination = { stdout: HELP, stderr: '', code: NOTHING_WRONG };

function emit(response: DeclaredResponse, code: ExitCode): Termination {
  return { stdout: serializeResponse(response), stderr: '', code };
}

function responseTermination(response: DeclaredResponse, answeredCode: ExitCode = NOTHING_WRONG): Termination {
  return emit(response, isConfigError(response.result) ? CANNOT_REPORT : answeredCode);
}

export function resolvedInstant(now: string, clock: string): string {
  return now === '' ? clock : now;
}

export function route(argv: readonly string[], modules: readonly ModuleCommands[]): Route {
  const parsed = parseArgv(argv, modules);
  if (parsed.kind === 'refused') return { kind: 'argv-refused', reason: parsed.reason };

  return { kind: 'routed', invocation: parsed.invocation };
}

function assertNever(value: never): never {
  throw new Error(`unreachable gathered kind: ${JSON.stringify(value)}`);
}

function fromConfigOutcome<Result>(
  outcome: ConfigOutcome<Result>,
  onRejected: (faults: readonly ConfigFault<string>[]) => Termination,
  onAnswered: (result: Result) => Termination,
): Termination {
  if (outcome.kind === 'answered') return onAnswered(outcome.result);
  const { faults, lines = [] } = outcome;
  return { ...onRejected(faults), stderr: lines.map((line) => `${line}\n`).join('') };
}

function queryTermination(gathered: QueryGathered): Termination {
  if (gathered.batch) {
    return fromConfigOutcome(
      gathered.outcome,
      (faults) => responseTermination(batchQueryResponse(gathered, configError(faults))),
      (results) => responseTermination(batchQueryResponse(gathered, { results })),
    );
  }
  return fromConfigOutcome(
    gathered.outcome,
    (faults) => responseTermination(queryResponse(gathered, configError(faults))),
    (result) => responseTermination(queryResponse(gathered, result)),
  );
}

export function withCorpusGuard<TCorpus, TResult>(
  corpus: TCorpus | undefined,
  whenPresent: (corpus: TCorpus) => TResult,
): { readonly kind: 'no-root' } | TResult {
  if (corpus === undefined) return { kind: 'no-root' };
  return whenPresent(corpus);
}

function withCorpus<T extends { readonly kind: string }>(
  outcome: { readonly kind: 'no-root' } | T,
  whenPresent: (validOutcome: T) => Termination,
): Termination {
  if (outcome.kind === 'no-root') return USAGE_ERROR;
  return whenPresent(outcome as T);
}

function auditTermination(gathered: AuditGathered): Termination {
  return withCorpus(gathered.outcome, (outcome) => {
    if (outcome.kind === 'unreadable') {
      return cannotReport(unreadableGovernedFile(outcome.path));
    }

    return fromConfigOutcome(
      outcome,
      (faults) => responseTermination(auditResponse(gathered, configError(faults))),
      (result) => responseTermination(auditResponse(gathered, result)),
    );
  });
}

function assessTermination(gathered: AssessGathered): Termination {
  return fromConfigOutcome(
    gathered.outcome,
    (faults) => responseTermination(assessResponse(gathered, configError(faults))),
    (result) => responseTermination(assessResponse(gathered, result)),
  );
}

function checkTermination(gathered: CheckGathered): Termination {
  return withCorpus(gathered.outcome, (outcome) => {
    if (outcome.kind === 'path-refused') return cannotReport(usageRefusal(outcome.reason));
    if (outcome.kind === 'unreadable') {
      return cannotReport(unreadableGovernedFile(outcome.path));
    }

    return fromConfigOutcome(
      outcome,
      (faults) => responseTermination(checkResponse(gathered, configError(faults))),
      (result) => {
        const { indexes = [], summary } = result;
        const wrong = summary.invalidFiles > 0 || indexes.length > 0;
        const answer = responseTermination(checkResponse(gathered, result), wrong ? CORPUS_IS_WRONG : NOTHING_WRONG);
        return { ...answer, stderr: findingSentences(indexes, gathered) };
      },
    );
  });
}

function indexTermination(gathered: IndexGathered): Termination {
  return withCorpus(gathered.outcome, (outcome) => {
    if (outcome.kind === 'unreadable') return cannotReport(unreadableGovernedFile(outcome.path));

    return fromConfigOutcome(
      outcome,
      (faults) => responseTermination(indexResponse(gathered, configError(faults))),
      (result) => {
        const code = result.refused.length > 0 ? CORPUS_IS_WRONG : NOTHING_WRONG;
        const answer = responseTermination(indexResponse(gathered, result), code);
        return { ...answer, stderr: refusalSentences(result) };
      },
    );
  });
}

function terminationForCommand(gathered: CommandGathered): Termination {
  switch (gathered.kind) {
    case 'query':
      return queryTermination(gathered);
    case 'audit':
      return auditTermination(gathered);
    case 'assess':
      return assessTermination(gathered);
    case 'check':
      return checkTermination(gathered);
    case 'index':
      return indexTermination(gathered);
    default:
      return assertNever(gathered);
  }
}

export function terminationFor(gathered: Gathered): Termination {
  switch (gathered.kind) {
    case 'argv-refused':
      return cannotReport(usageRefusal(gathered.reason));
    case 'help':
      return HELP_ANSWER;
    default:
      return terminationForCommand(gathered);
  }
}
