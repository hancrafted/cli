import { posix, win32 } from 'node:path';

import type { Checked, ConfigKey, ConfigSection, ShapeChecks } from '@hancrafted/kernel';

import { PLAN_NAMES, PLAN_OF_HOOK } from './plan-names.pure.ts';
import type {
  BuildSettings,
  GitHook,
  LaneId,
  MutationSettings,
  OwnStep,
  PlanName,
  PlanPosition,
  VerifySettings,
} from './plan.types.ts';

const KEYS = ['gitHooks', 'testBudgetMilliseconds', 'build', 'mutation', 'steps'];
const STEP_KEYS = ['command', 'args', 'lane', 'runsIn', 'outputFiles', 'showOutput'];
const LANES: readonly [LaneId, ...LaneId[]] = ['always', 'docs', 'code', 'slow', 'build', 'mutation'];

const GIT_HOOKS = Object.keys(PLAN_OF_HOOK) as readonly GitHook[];

const invalid = <Value>(value: Value, key: ConfigKey, wayOut: string): Checked<Value> => ({
  value,
  faults: [{ code: 'CONFIG_INVALID_VALUE', key, wayOut }],
});

const faultsIn = (...parts: readonly Checked<unknown>[]) => parts.flatMap(({ faults }) => faults);

const named = (text: Checked<string>, key: ConfigKey, wayOut: string): Checked<string> =>
  text.faults.length === 0 && text.value.trim() === '' ? invalid('', key, wayOut) : text;

const hookCheck =
  (shape: ShapeChecks) =>
  (value: unknown, key: ConfigKey): Checked<PlanName | false> => {
    if (value === false) return { value, faults: [] };
    const plan = shape.choice(value, key, PLAN_NAMES);
    return plan.faults.length === 0 ? plan : invalid(false, key, `must be one of ${PLAN_NAMES.join(', ')}, or false`);
  };

function checkHooks(
  raw: unknown = {},
  shape: ShapeChecks,
): Checked<Pick<VerifySettings, 'gitHooks' | 'requiredHooks'>> {
  const own = shape.record(raw, ['gitHooks'], GIT_HOOKS);
  const set = GIT_HOOKS.filter((hook) => Object.hasOwn(own.value, hook));
  const plans = set.map((hook) => ({ hook, plan: hookCheck(shape)(own.value[hook], ['gitHooks', hook]) }));
  return {
    value: {
      gitHooks: { ...PLAN_OF_HOOK, ...Object.fromEntries(plans.map(({ hook, plan }) => [hook, plan.value])) },
      requiredHooks: plans.filter(({ plan }) => plan.value !== false).map(({ hook }) => hook),
    },
    faults: faultsIn(own, ...plans.map(({ plan }) => plan)),
  };
}

function checkBuild(raw: unknown, shape: ShapeChecks): Checked<BuildSettings | undefined> {
  if (raw === undefined) return { value: raw, faults: [] };
  const build = shape.record(raw, ['build'], ['script', 'inputFiles']);
  const wayOut = 'must be the name of a script in package.json, such as build';
  const script = named(shape.text(build.value.script, ['build', 'script']), ['build', 'script'], wayOut);
  const { inputFiles: files = [] } = build.value;
  const inputFiles = shape.list(files, ['build', 'inputFiles'], shape.text);
  return {
    value: { script: script.value, inputFiles: inputFiles.value },
    faults: faultsIn(build, script, inputFiles),
  };
}

function checkMutation(raw: unknown, shape: ShapeChecks): Checked<MutationSettings> {
  const mutation = shape.record(raw, ['mutation'], ['minScorePercent', 'timeBudgetSeconds']);
  const percent = { least: 1, most: 100 };
  const minScorePercent = shape.number(mutation.value.minScorePercent, ['mutation', 'minScorePercent'], percent);
  const seconds = ['mutation', 'timeBudgetSeconds'];
  const timeBudgetSeconds = shape.number(mutation.value.timeBudgetSeconds, seconds, { least: 1 });
  return {
    value: { minScorePercent: minScorePercent.value, timeBudgetSeconds: timeBudgetSeconds.value },
    faults: faultsIn(mutation, minScorePercent, timeBudgetSeconds),
  };
}

function fileProblem(file: string): string | undefined {
  if (file === '') return 'must be the path of a file, such as dist/app';
  if (posix.isAbsolute(file) || win32.isAbsolute(file)) return `"${file}" is absolute; name a path of the project`;
  if (file.split(/[\\/]/).includes('..')) return `"${file}" leaves the project through ..; name a path inside it`;
  return /[\\/]$/.test(file) ? `"${file}" is a folder; name each file` : undefined;
}

const outputCheck =
  (shape: ShapeChecks) =>
  (value: unknown, key: ConfigKey): Checked<string> => {
    const file = shape.text(value, key);
    const problem = file.faults.length === 0 ? fileProblem(file.value) : undefined;
    return problem === undefined ? file : invalid('', key, problem);
  };

const positionCheck =
  (shape: ShapeChecks) =>
  (value: unknown, key: ConfigKey): Checked<PlanPosition> => {
    const position = shape.record(value, key, ['plan', 'phase', 'args']);
    const plan = shape.choice(position.value.plan, [...key, 'plan'], PLAN_NAMES);
    const phase = shape.number(position.value.phase, [...key, 'phase'], { least: 1, whole: true });
    const inPlan = { plan: plan.value, phase: phase.value };
    if (position.value.args === undefined) return { value: inPlan, faults: faultsIn(position, plan, phase) };
    const args = shape.list(position.value.args, [...key, 'args'], shape.text);
    return { value: { ...inPlan, args: args.value }, faults: faultsIn(position, plan, phase, args) };
  };

const NO_POSITION = 'must name at least one plan, such as [{ plan: push, phase: 1 }]; delete a step that must not run';

function checkPositions(value: unknown, key: ConfigKey, shape: ShapeChecks): Checked<readonly PlanPosition[]> {
  const positions = shape.list(value, key, positionCheck(shape));
  return Array.isArray(value) && value.length === 0 ? invalid(positions.value, key, NO_POSITION) : positions;
}

function checkStep(raw: unknown, key: ConfigKey, shape: ShapeChecks): Checked<OwnStep> {
  const step = shape.record(raw, key, STEP_KEYS);
  const { args: ownArgs = [], outputFiles: files = [], showOutput: shows = false } = step.value;
  const at = [...key, 'command'];
  const command = named(shape.text(step.value.command, at), at, 'must be the name of a program, such as npm');
  const args = shape.list(ownArgs, [...key, 'args'], shape.text);
  const lane = shape.choice(step.value.lane, [...key, 'lane'], LANES);
  const runsIn = checkPositions(step.value.runsIn, [...key, 'runsIn'], shape);
  const outputFiles = shape.list(files, [...key, 'outputFiles'], outputCheck(shape));
  const showOutput = shape.flag(shows, [...key, 'showOutput']);
  return {
    value: {
      command: command.value,
      args: args.value,
      lane: lane.value,
      runsIn: runsIn.value,
      outputFiles: outputFiles.value,
      showOutput: showOutput.value,
    },
    faults: faultsIn(step, command, args, lane, runsIn, outputFiles, showOutput),
  };
}

function checkSteps(raw: unknown, shape: ShapeChecks): Checked<VerifySettings['steps']> {
  const steps = shape.record(raw, ['steps'], 'any');
  const checked = Object.entries(steps.value).map(([name, step]) => ({
    name,
    step: checkStep(step, ['steps', name], shape),
  }));
  return {
    value: Object.fromEntries(checked.map(({ name, step }) => [name, step.value])),
    faults: faultsIn(steps, ...checked.map(({ step }) => step)),
  };
}

export const VERIFY_SECTION: ConfigSection<'verify', VerifySettings> = {
  name: 'verify',
  defaults: {
    testBudgetMilliseconds: 3000,
    mutation: { minScorePercent: 60, timeBudgetSeconds: 300 },
    steps: {},
  },
  check: (merged, shape) => {
    const verify = shape.record(merged, [], KEYS);
    const hooks = checkHooks(verify.value.gitHooks, shape);
    const budget = shape.number(verify.value.testBudgetMilliseconds, ['testBudgetMilliseconds'], { least: 1 });
    const build = checkBuild(verify.value.build, shape);
    const mutation = checkMutation(verify.value.mutation, shape);
    const steps = checkSteps(verify.value.steps, shape);
    return {
      value: {
        ...hooks.value,
        testBudgetMilliseconds: budget.value,
        build: build.value,
        mutation: mutation.value,
        steps: steps.value,
      },
      faults: faultsIn(verify, hooks, budget, build, mutation, steps),
    };
  },
};
