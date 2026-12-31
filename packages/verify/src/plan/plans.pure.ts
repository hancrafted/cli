import type { PlanBuilt, ClassifiedPlan, PlanSpec, SnapshotSplit } from './plans.types.ts';
import { changeKind, touches } from './change-kind.pure.ts';
import type { BinNeed, Changes, LaneId, Plan, PlanName, SinceBase, Step, VerifyConfig } from './plan.types.ts';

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
  const { baseBranch, buildScript, buildGlobs } = config;
  if (buildScript === null) return { build: false, note: 'no build script is configured: skipping the build' };
  const reason = [
    [pushToBase(config, pushedRefs), `push to ${baseBranch}`],
    [mergeBase === null, `no merge-base with ${baseBranch}`],
    [touches(paths, buildGlobs), `a build input changed since ${mergeBase}`],
  ].find(([applies]) => applies);
  if (reason !== undefined) return { build: true, note: `${reason[1] as string}: building` };
  return { build: false, note: `no build input changed since ${mergeBase}: skipping the build` };
}

function buildStep(scriptName: string): Step {
  return npmScript('build', scriptName, 'build');
}

const WITHOUT_BASE: SinceBase = { kind: 'sinceBase', mergeBase: null, paths: [], pushedRefs: [] };

function pushPhases(config: VerifyConfig, changes: Changes): PlanBuilt {
  const since = changes.kind === 'sinceBase' ? changes : WITHOUT_BASE;
  const decision = decideBuild(config, since);
  const phases = [...ALL_PHASES(), [slowStep(since.mergeBase)], [MUTATION]];
  if (decision.build && config.buildScript !== null) phases.push([buildStep(config.buildScript)], [BUILD_TESTS]);
  const { baseBranch } = config;
  const noBase =
    since.mergeBase === null
      ? [
          `no merge-base with ${baseBranch} (no origin/${baseBranch} or ${baseBranch} ref in this checkout, or no shared history): running the whole slow lane`,
        ]
      : [];
  return { phases, notes: [...noBase, decision.note] };
}

function ciBuildPhases(buildScript: string | null): Step[][] {
  return buildScript === null ? [] : [[buildStep(buildScript)], [BUILD_TESTS]];
}

const LOCAL = { audience: 'developer', preflight: true, priority: 'other', hook: null, stamps: false } as const;
const CI = { audience: 'ci', preflight: false, priority: 'other', hook: null, stamps: false } as const;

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
    hook: 'commit',
    changes: 'staged',
    phases: () => ({
      phases: [[LINT_STAGED], [ARCHGATE_CHANGED_ADRS, DOCS, TYPECHECK, vitest('fast', ['--changed'])]],
    }),
  },
  all: { ...LOCAL, changes: 'none', phases: () => ({ phases: ALL_PHASES() }) },
  push: { ...LOCAL, priority: 'push', hook: 'push', stamps: true, changes: 'sinceBase', phases: pushPhases },
  static: { ...CI, changes: 'sinceBase', phases: () => ({ phases: STATIC_PHASES() }) },
  unit: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [[vitest('fast', [])]] }) },
  slow: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [] }) },
  nightly: { ...CI, changes: 'none', phases: () => ({ phases: NIGHTLY_PHASES() }) },
  build: { ...CI, changes: 'sinceBase', phases: (config) => ({ phases: ciBuildPhases(config.buildScript) }) },
  acceptance: { ...CI, changes: 'sinceBase', phases: () => ({ phases: [] }) },
};

export const NO_CHANGES: Changes = { kind: 'none' };

function withExtraSteps(plan: Plan, config: VerifyConfig): Plan {
  const extra = config.extraSteps.filter((step) => step.plans.includes(plan.name));
  if (extra.length === 0) return plan;
  const phases = plan.phases.map((phase) => [...phase]);
  for (const { phase, name: stepName, command, args, lane, outputs, showOutput } of extra) {
    const index = (phase ?? Math.max(phases.length, 1)) - 1;
    const step = {
      name: stepName,
      command,
      args,
      lane,
      ...(outputs === undefined ? {} : { outputs }),
      ...(showOutput === undefined ? {} : { showOutput }),
    };
    phases[index] = [...(phases[index] ?? []), step];
  }
  return { ...plan, phases: phases.filter((phase) => phase.length > 0) };
}

export function planFor(name: PlanName, config: VerifyConfig, changes: Changes = NO_CHANGES): ClassifiedPlan {
  const spec = PLANS[name];
  const { phases, notes = [] } = spec.phases(config, changes);
  const { audience, preflight } = spec;
  const plan = withExtraSteps({ name, label: `verify:${name}`, preflight, audience, phases }, config);
  const docsOnly = changes.kind !== 'none' && changeKind(changes.paths, config.docsGlobs).docsOnly;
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
