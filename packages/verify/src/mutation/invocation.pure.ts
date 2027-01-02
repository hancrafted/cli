import { join } from 'node:path';

import type { MutationSettings } from '../plan/plan.types.ts';
import type { MutationMode, MutationFacts, Invocation, MutationVerdict } from './invocation.types.ts';

export const RUNNER_CONFIG = 'vitest.mutation.config.ts';

function scopeArgs(mode: MutationMode, mergeBase: string | null): { args: string[]; notes: string[] } {
  if (mode === 'gate') return { args: ['--all'], notes: [] };
  if (mergeBase === null)
    return {
      args: ['--all'],
      notes: ['no merge-base with the default branch: mutating the whole codebase until the time cap'],
    };
  return { args: ['--base', mergeBase], notes: [] };
}

export function invocation(mode: MutationMode, settings: MutationSettings, facts: MutationFacts): Invocation {
  const scope = scopeArgs(mode, facts.mergeBase);
  const args = ['mutation', ...scope.args, '--type-aware', '--typecheck', '--allow-dirty'];
  if (facts.hasRunnerConfig) args.push('--runner-config', RUNNER_CONFIG);
  if (mode === 'advisory') args.push('--time-budget', `${settings.timeBudgetSeconds}s`);
  if (mode === 'gate') args.push('--min-score', String(settings.minScorePercent));
  return {
    args,
    notes: scope.notes,
  };
}

export function verdictOf(mode: MutationMode, settings: MutationSettings, fallowCode: number): MutationVerdict {
  if (mode === 'advisory') {
    const failed = fallowCode > 1;
    const state = failed ? `fallow failed with exit code ${fallowCode}` : 'done';
    return {
      outcome: 'succeeded',
      line: `${failed ? '✖' : '✔'} mutation (advisory): ${state}. It stops starting mutants after ${settings.timeBudgetSeconds} s and never blocks the push.`,
    };
  }
  if (fallowCode === 0)
    return { outcome: 'succeeded', line: `✔ mutation gate: the score is at or above ${settings.minScorePercent}%` };
  if (fallowCode === 1)
    return { outcome: 'answeredNo', line: `✖ mutation gate: the score is below ${settings.minScorePercent}%` };
  return { outcome: 'environmentFailed', line: `✖ mutation gate: fallow failed with exit code ${fallowCode}` };
}

export function cacheDirectory(gitCommonDir: string | null, ci: boolean): string | null {
  if (ci || gitCommonDir === null) return null;
  return join(gitCommonDir, 'harness-cache', 'fallow');
}
