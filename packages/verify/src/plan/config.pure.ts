import { posix, win32 } from 'node:path';

import { InvalidCall } from '../lib/invalid-call.pure.ts';
import { isRecord } from '../lib/json.pure.ts';
import { PLAN_NAMES } from './plan-names.pure.ts';
import type { ExtraStep, LaneId, MutationSettings, PlanName, VerifyConfig } from './plan.types.ts';

const DEFAULT_TEST_BUDGET_MILLISECONDS = 3_000;
const DEFAULT_MUTATION_MIN_SCORE = 60;
const DEFAULT_MUTATION_TIME_BUDGET_SECONDS = 300;

const EXTRA_LANES: readonly LaneId[] = ['docs', 'code'];

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function fail(where: string, message: string): never {
  throw new InvalidCall(`harness.config.json: ${where} ${message}`);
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

function showOutputOf(value: unknown, where: string): { showOutput?: true } {
  if (value === undefined) return {};
  if (value !== true) fail(where, 'must be true, or be left out');
  return { showOutput: true };
}

function outputProblem(output: string): string | undefined {
  if (output === '') return 'must not name an empty path';
  if (posix.isAbsolute(output) || win32.isAbsolute(output)) return `must name paths under the root, not ${output}`;
  if (output.split(/[\\/]/).includes('..')) return `must not leave the root through "..": ${output}`;
  if (/[\\/]$/.test(output)) return `must name files, and ${output} is a directory, not a file`;
  return undefined;
}

function outputsOf(value: unknown, where: string): { outputs?: string[] } {
  if (value === undefined) return {};
  const outputs = listOf<string>(value, null, where);
  if (outputs.length === 0) fail(where, 'must name at least one file, or be left out');
  for (const output of outputs) {
    const problem = outputProblem(output);
    if (problem !== undefined) fail(where, problem);
  }
  return { outputs };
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
    ...outputsOf(value.outputs, `${where}.outputs`),
    ...showOutputOf(value.showOutput, `${where}.showOutput`),
  };
}

const HOOK_NAME = /^[a-z][a-z-]*$/;

function hooksOf(value: unknown): string[] {
  const names = listOf<string>(value ?? [], null, 'hooks');
  if (!names.every((name) => HOOK_NAME.test(name))) fail('hooks', 'must name git hooks such as pre-commit');
  return names;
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
  if (!isRecord(raw)) throw new InvalidCall('harness.config.json: must be a JSON object');
  const config = raw;
  const extra = config.extraVerifySteps ?? [];
  if (!Array.isArray(extra)) throw new InvalidCall('harness.config.json: extraVerifySteps must be a list');
  return {
    baseBranch: optionalString(config.baseBranch, 'baseBranch') ?? detectedBaseBranch,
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
