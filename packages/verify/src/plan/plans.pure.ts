import { changeKind, touches } from './change-kind.pure.ts';
import type {
  BinNeed,
  Changes,
  LaneId,
  OwnStep,
  Plan,
  PlanName,
  PlanPosition,
  SinceBase,
  Step,
  VerifyConfig,
} from './plan.types.ts';
import type { PlanBuilt, ClassifiedPlan, PlanSpec, SnapshotSplit } from './plans.types.ts';

const npmScript = (name: string, scriptName: string, lane: LaneId): Step => ({
  name,
  command: 'npm',
  args: ['run', '-s', scriptName],
  lane,
  requires: { script: scriptName },
});

interface Tool {
  name: string;
  failureHint?: string;
  bin: string;
  needs?: BinNeed;
  args: string[];
  lane: LaneId;
}

const tool = ({ name, bin, args, lane, failureHint, needs }: Tool): Step => ({
  name,
  ...(failureHint === undefined ? {} : { failureHint }),
  command: bin,
  args,
  lane,
  requires: needs === undefined ? { bin } : { bin, needs },
});

const BASE_THAT_NEVER_RESOLVES = 'refs/hancrafted/no-base';
const CONSOLE_REPORT = ['--output', 'console'];
const ARCHGATE_HINT = 'each rule above names its ADR, which you can read in .archgate/adrs/ for why and how to fix';
const ARCHGATE_CHANGED_ADRS = tool({
  name: 'archgate',
  bin: 'archgate',
  needs: 'archgate-project',
  args: ['check', ...CONSOLE_REPORT],
  lane: 'docs',
  failureHint: ARCHGATE_HINT,
});
const ARCHGATE_EVERY_ADR = tool({
  name: 'archgate',
  bin: 'archgate',
  needs: 'archgate-project',
  args: ['check', '--base', BASE_THAT_NEVER_RESOLVES, ...CONSOLE_REPORT],
  lane: 'docs',
  failureHint: ARCHGATE_HINT,
});
const DOCS = npmScript('docs', 'check:docs', 'docs');
const FORMAT = npmScript('format', 'format:check', 'docs');
const LINT = npmScript('lint', 'lint', 'code');
const LINT_FAST = tool({ name: 'lint', bin: 'oxlint', args: ['.'], lane: 'code' });
const TYPECHECK = tool({ name: 'typecheck', bin: 'tsc', needs: 'typescript-input', args: ['--noEmit'], lane: 'code' });
const KNIP = npmScript('knip', 'knip', 'code');
const BOUNDARIES = npmScript('boundaries', 'boundaries', 'code');
const LINT_STAGED: Step = {
  ...tool({ name: 'lint-staged', bin: 'lint-staged', needs: 'lint-staged-config', args: [], lane: 'always' }),
  beforeSnapshot: true,
};

const vitest = (suite: 'fast' | 'slow', args: string[]): Step => ({
  name: suite === 'fast' ? 'test' : 'slow',
  command: 'vitest',
  args: ['run', ...args],
  lane: suite === 'fast' ? 'code' : 'slow',
  requires: suite === 'fast' ? { bin: 'vitest' } : { file: 'vitest.slow.config.ts' },
  test: { suite },
});

const SLOW_CONFIG = ['--config', 'vitest.slow.config.ts'];

const BUILD_TESTS: Step = {
  name: 'build-tests',
  command: 'vitest',
  args: ['run', '--config', 'vitest.build.config.ts', '--passWithNoTests'],
  lane: 'build',
  requires: { file: 'vitest.build.config.ts' },
  test: { suite: 'build' },
};

const MUTATION: Step = { ...npmScript('mutation', 'test:mutation', 'mutation'), showOutput: true };

const ALL_PHASES = (): Step[][] => [
  [ARCHGATE_EVERY_ADR, DOCS, FORMAT],
  [LINT, TYPECHECK, vitest('fast', []), KNIP, BOUNDARIES],
];

const STATIC_PHASES = (): Step[][] => ALL_PHASES().map((phase) => phase.filter((step) => step.test === undefined));

const NIGHTLY_PHASES = (): Step[][] => [[vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']), vitest('fast', [])]];

function pushToBase(config: VerifyConfig, pushedRefs: readonly string[]): boolean {
  return pushedRefs.includes(`refs/heads/${config.baseBranch}`);
}

function slowStep(mergeBase: string | null): Step {
  if (mergeBase === null) return vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']);
  return vitest('slow', [...SLOW_CONFIG, '--changed', mergeBase, '--passWithNoTests']);
}

interface BuildDecision {
  build: boolean;
  note: string;
}

function decideBuild(config: VerifyConfig, since: SinceBase): BuildDecision {
  const { mergeBase, paths, pushedRefs } = since;
  const { baseBranch, build } = config;
  if (build === undefined) return { build: false, note: 'no build script is configured: skipping the build' };
  const reason = [
    [pushToBase(config, pushedRefs), `push to ${baseBranch}`],
    [mergeBase === null, `no merge-base with ${baseBranch}`],
    [touches(paths, build.inputFiles), `a build input changed since ${mergeBase}`],
  ].find(([applies]) => applies);
  if (reason !== undefined) return { build: true, note: `${reason[1] as string}: building` };
  return { build: false, note: `no build input changed since ${mergeBase}: skipping the build` };
}

function buildPhases(build: VerifyConfig['build']): Step[][] {
  return build === undefined ? [] : [[npmScript('build', build.script, 'build')], [BUILD_TESTS]];
}

const WITHOUT_BASE: SinceBase = { kind: 'sinceBase', mergeBase: null, paths: [], pushedRefs: [] };

function pushPhases(config: VerifyConfig, changes: Changes): PlanBuilt {
  const since = changes.kind === 'sinceBase' ? changes : WITHOUT_BASE;
  const decision = decideBuild(config, since);
  const phases = [...ALL_PHASES(), [slowStep(since.mergeBase)], [MUTATION]];
  if (decision.build) phases.push(...buildPhases(config.build));
  const { baseBranch } = config;
  const noBase =
    since.mergeBase === null
      ? [
          `no merge-base with ${baseBranch} (no origin/${baseBranch} or ${baseBranch} ref in this checkout, or no shared history): running the whole slow lane`,
        ]
      : [];
  return { phases, notes: [...noBase, decision.note] };
}

const LOCAL = { audience: 'developer', preflight: true, priority: 'other' } as const;
const CI = { audience: 'ci', preflight: false, priority: 'other' } as const;

export const PLANS: Readonly<Record<PlanName, PlanSpec>> = {
  quick: {
    ...LOCAL,
    preflight: false,
    changes: 'none',
    phases: () => ({ phases: [[LINT_FAST, FORMAT, TYPECHECK, vitest('fast', ['--changed'])]] }),
  },
  commit: {
    ...LOCAL,
    priority: 'commit',
    changes: 'staged',
    phases: () => ({
      phases: [[LINT_STAGED], [ARCHGATE_CHANGED_ADRS, DOCS, TYPECHECK, vitest('fast', ['--changed'])]],
    }),
  },
  all: { ...LOCAL, changes: 'none', phases: () => ({ phases: ALL_PHASES() }) },
  push: { ...LOCAL, priority: 'push', changes: 'sinceBase', phases: pushPhases },
  static: { ...CI, changes: 'sinceBase', phases: () => ({ phases: STATIC_PHASES() }) },
  unit: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [[vitest('fast', [])]] }) },
  slow: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [] }) },
  nightly: { ...CI, changes: 'none', phases: () => ({ phases: NIGHTLY_PHASES() }) },
  build: { ...CI, changes: 'sinceBase', phases: (config) => ({ phases: buildPhases(config.build) }) },
  acceptance: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [] }) },
};

export const NO_CHANGES: Changes = { kind: 'none' };

function ownStep(name: string, step: OwnStep, position: PlanPosition): Step {
  const { command, args, lane, outputFiles, showOutput } = step;
  return {
    name,
    command,
    args: [...(position.args ?? args)],
    lane,
    ...(outputFiles.length === 0 ? {} : { outputs: [...outputFiles] }),
    ...(showOutput ? { showOutput } : {}),
  };
}

function withOwnSteps(plan: Plan, { steps }: VerifyConfig): Plan {
  const byPhase = new Map(plan.phases.map((phase, index) => [index + 1, phase]));
  for (const [name, step] of Object.entries(steps)) {
    for (const position of step.runsIn.filter((place) => place.plan === plan.name)) {
      byPhase.set(position.phase, [...(byPhase.get(position.phase) ?? []), ownStep(name, step, position)]);
    }
  }
  const phases = [...byPhase].toSorted(([one], [other]) => one - other).map(([, phase]) => phase);
  return { ...plan, phases: phases.filter((phase) => phase.length > 0) };
}

export function planFor(name: PlanName, config: VerifyConfig, changes: Changes = NO_CHANGES): ClassifiedPlan {
  const spec = PLANS[name];
  const { phases, notes = [] } = spec.phases(config, changes);
  const { audience, preflight, priority } = spec;
  const plan = withOwnSteps({ name, label: `verify:${name}`, preflight, audience, priority, phases }, config);
  const docsOnly = changes.kind !== 'none' && changeKind(changes.paths, config.documentFiles).docsOnly;
  if (!docsOnly) return { plan, notes, docsOnly };
  const docsLanes = new Set<LaneId>(['always', 'docs']);
  const kept = plan.phases.map((phase) => phase.filter((step) => docsLanes.has(step.lane)));
  const docsPlan = { ...plan, phases: kept.filter((phase) => phase.length > 0) };
  return { plan: docsPlan, notes: [...notes, 'docs-only change: running the docs lane only'], docsOnly };
}

export const skippable = ({ plan, docsOnly }: ClassifiedPlan): boolean => docsOnly && plan.phases.length === 0;

export function stepNames(plan: Plan): string[] {
  return [...new Set(plan.phases.flat().map((step) => step.name))].sort();
}

function keepSteps(plan: Plan, keep: (step: Step) => boolean): Plan {
  const phases = plan.phases.map((phase) => phase.filter(keep)).filter((phase) => phase.length > 0);
  return { ...plan, phases };
}

export function splitAtSnapshot(plan: Plan): SnapshotSplit {
  return {
    beforeSnapshot: keepSteps(plan, (step) => step.beforeSnapshot === true),
    onSnapshot: keepSteps(plan, (step) => step.beforeSnapshot !== true),
  };
}
