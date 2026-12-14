import type { JsonObject, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { CALLS_THE_BINARY } from '../plan/verify-command.pure.ts';

export const HARNESS_IGNORES = ['.agents/**', '.claude/**', '.worktrees/**'];

const TOOL_IGNORES = ['node_modules/**', 'dist/**', 'coverage/**'];

export const ARCHGATE_TS = '.archgate/**/*.ts';

export const ARCHGATE_ADR_DOCS = '.archgate/adrs/*.md';

export function ignoredPaths(input: PlanInput, archgateGlob = '.archgate/**'): string[] {
  return [...HARNESS_IGNORES, ...TOOL_IGNORES, ...(has(input, 'archgate') ? [archgateGlob] : [])];
}

export const binariesOutsideTheProject = (input: PlanInput): JsonObject =>
  CALLS_THE_BINARY.some((id) => has(input, id)) ? { ignoreBinaries: ['hancrafted'] } : {};
