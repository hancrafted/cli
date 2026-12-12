import type { Unreadable } from '../../../foundation/read-corpus.ts';
import type { ModuleCommands, ReportingCommand } from '../argv/argv.types.ts';
import { REPORTING_COMMANDS } from '../argv/reporting-commands.pure.ts';
import type { Implementing, ModuleAnswer } from './module-answers.types.ts';

export function gatherAnswers<TModule extends { readonly key: string }, TAnswer>(
  modules: readonly TModule[],
  ask: (module: TModule) => TAnswer,
): ModuleAnswer<TAnswer>[] {
  return modules.map((module) => ({ module: module.key, answer: ask(module) }));
}

export function implementing<
  TModule extends Partial<Record<ReportingCommand, unknown>>,
  TVerb extends ReportingCommand,
>(modules: readonly TModule[], verb: TVerb): Implementing<TModule, TVerb>[] {
  return modules.filter((module): module is Implementing<TModule, TVerb> => module[verb] !== undefined);
}

export function moduleCommands<TModule extends { readonly key: string } & Partial<Record<ReportingCommand, unknown>>>(
  modules: readonly TModule[],
): ModuleCommands[] {
  return modules.map((module) => ({
    key: module.key,
    commands: REPORTING_COMMANDS.filter((verb) => module[verb] !== undefined),
  }));
}

export function inScope<TModule extends { readonly key: string }>(
  modules: readonly TModule[],
  keys: readonly string[],
): TModule[] {
  return modules.filter((module) => keys.includes(module.key));
}

function isUnreadable<TAnswer>(answer: TAnswer | Unreadable): answer is Unreadable {
  return typeof answer === 'object' && answer !== null && 'kind' in answer && answer.kind === 'unreadable';
}

export function settledAnswers<TAnswer>(
  answers: readonly ModuleAnswer<TAnswer | Unreadable>[],
): Unreadable | ModuleAnswer<TAnswer>[] {
  const settled: ModuleAnswer<TAnswer>[] = [];
  for (const { module, answer } of answers) {
    if (isUnreadable(answer)) return answer;
    settled.push({ module, answer });
  }
  return settled;
}
