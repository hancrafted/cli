import { PLAN_NAMES } from './plan-names.pure.ts';
import type { ExtraStep, LaneId, MutationSettings, PlanName, VerifyConfig } from './plan.types.ts';

export const DEFAULT_PACKAGE_GLOB: readonly string[] = ['src/packages/*'];

const DEFAULT_TEST_BUDGET_MILLISECONDS = 3_000;
const DEFAULT_MUTATION_MIN_SCORE = 60;
const DEFAULT_MUTATION_TIME_BUDGET_SECONDS = 300;

const EXTRA_LANES: readonly LaneId[] = ['docs', 'code'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function fail(where: string, message: string): never {
  throw new Error(`harness.config.json: ${where} ${message}`);
}

function listOf<T extends string>(value: unknown, allowed: readonly T[] | null, where: string): T[] {
  const valid = isStringList(value) && (allowed === null || value.every((item) => allowed.includes(item as T)));
  if (!valid) fail(where, allowed === null ? 'must be a list of strings' : `must name only ${allowed.join(', ')}`);
  return value as T[];
}

function laneOf(value: unknown, where: string): LaneId {
  if (!EXTRA_LANES.includes(value as LaneId)) fail(where, `must be one of ${EXTRA_LANES.join(', ')}`);
  return value as LaneId;
}

function phaseOf(value: unknown, where: string): { phase?: number } {
  if (value === undefined) return {};
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) fail(where, 'must be a whole number from 1');
  return { phase: value };
}

function extraStep(value: unknown, index: number): ExtraStep {
  const where = `extraVerifySteps[${index}]`;
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.command !== 'string')
    fail(where, 'needs a string "name" and "command"');
  return {
    name: value.name,
    command: value.command,
    args: listOf(value.args ?? [], null, `${where}.args`),
    plans: listOf<PlanName>(value.plans ?? ['all', 'push'], PLAN_NAMES, `${where}.plans`),
    lane: laneOf(value.lane ?? 'code', `${where}.lane`),
    ...phaseOf(value.phase, `${where}.phase`),
  };
}

const HOOK_NAME = /^[a-z][a-z-]*$/;

function hooksOf(value: unknown): string[] {
  const names = listOf<string>(value ?? [], null, 'hooks');
  if (!names.every((name) => HOOK_NAME.test(name))) fail('hooks', 'must name git hooks such as pre-commit');
  return names;
}

const PACKAGE_GLOB_SEGMENT = /^(?:\*|(?!\.{1,2}$)[A-Za-z0-9._-]+)$/;

function packageGlobOf(value: unknown): readonly string[] {
  if (value === undefined) return DEFAULT_PACKAGE_GLOB;
  const globs = listOf<string>(typeof value === 'string' ? [value] : value, null, 'packageGlob');
  const valid =
    globs.length > 0 && globs.every((glob) => glob.split('/').every((segment) => PACKAGE_GLOB_SEGMENT.test(segment)));
  if (!valid) fail('packageGlob', 'must be a folder glob or a list of them, where * stands for a whole folder name');
  return globs;
}

function nonEmptyString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') fail(where, 'must be a non-empty string');
  return value;
}

function stringListOr(value: unknown, where: string): string[] {
  return value === undefined ? [] : listOf<string>(value, null, where);
}

function optionalString(value: unknown, where: string): string | undefined {
  return value === undefined || value === null ? undefined : nonEmptyString(value, where);
}

function positiveNumberOr(value: unknown, fallback: number, where: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(where, 'must be a number above 0');
  return value;
}

function mutationSettings(config: Record<string, unknown>): MutationSettings {
  const minScore = positiveNumberOr(config.mutationMinScore, DEFAULT_MUTATION_MIN_SCORE, 'mutationMinScore');
  if (minScore > 100) fail('mutationMinScore', 'must be a percentage up to 100');
  return {
    minScore,
    timeBudgetSeconds: positiveNumberOr(
      config.mutationTimeBudgetSeconds,
      DEFAULT_MUTATION_TIME_BUDGET_SECONDS,
      'mutationTimeBudgetSeconds',
    ),
  };
}

export function parseVerifyConfig(raw: unknown, detectedBaseBranch: string): VerifyConfig {
  if (!isRecord(raw)) throw new Error('harness.config.json: must be a JSON object');
  const config = raw;
  const extra = config.extraVerifySteps ?? [];
  if (!Array.isArray(extra)) throw new Error('harness.config.json: extraVerifySteps must be a list');
  return {
    baseBranch: optionalString(config.baseBranch, 'baseBranch') ?? detectedBaseBranch,
    packageGlob: packageGlobOf(config.packageGlob),
    buildScript: optionalString(config.buildScript, 'buildScript') ?? null,
    buildGlobs: stringListOr(config.buildGlobs, 'buildGlobs'),
    extraSteps: extra.map(extraStep),
    hooks: hooksOf(config.hooks),
    docsGlobs: stringListOr(config.docsGlobs, 'docsGlobs'),
    testBudgetMilliseconds: positiveNumberOr(
      config.testBudgetMilliseconds,
      DEFAULT_TEST_BUDGET_MILLISECONDS,
      'testBudgetMilliseconds',
    ),
    mutation: mutationSettings(config),
  };
}
