import type { PlanResult, SnapshotSplit } from './plans.types.ts';
import { changeKind, touches } from './change-kind.pure.ts';
import type { Changes, LaneId, Plan, PlanAudience, PlanName, Step, VerifyConfig } from './plan.types.ts';

const npmScript = (name: string, scriptName: string, lane: LaneId): Step => ({
  name,
  command: 'npm',
  args: ['run', '-s', scriptName],
  lane,
  requires: { script: scriptName },
});

interface Tool {
  name: string;
  bin: string;
  args: string[];
  lane: LaneId;
}

const tool = ({ name, bin, args, lane }: Tool): Step => ({
  name,
  command: bin,
  args,
  lane,
  requires: { bin },
});

const BASE_THAT_NEVER_RESOLVES = 'refs/hancrafted/no-base';
const ARCHGATE_CHANGED_ADRS = tool({ name: 'archgate', bin: 'archgate', args: ['check'], lane: 'docs' });
const ARCHGATE_EVERY_ADR = tool({
  name: 'archgate',
  bin: 'archgate',
  args: ['check', '--base', BASE_THAT_NEVER_RESOLVES],
  lane: 'docs',
});
const DOCS = npmScript('docs', 'check:docs', 'docs');
const FORMAT = npmScript('format', 'format:check', 'docs');
const LINT = npmScript('lint', 'lint', 'code');
const LINT_FAST = tool({ name: 'lint', bin: 'oxlint', args: ['.'], lane: 'code' });
const TYPECHECK = tool({ name: 'typecheck', bin: 'tsc', args: ['--noEmit'], lane: 'code' });
const KNIP = npmScript('knip', 'knip', 'code');
const BOUNDARIES = npmScript('boundaries', 'boundaries', 'code');
const LINT_STAGED: Step = {
  ...tool({ name: 'lint-staged', bin: 'lint-staged', args: [], lane: 'always' }),
  beforeSnapshot: true,
};

interface PlanShape {
  name: PlanName;
  preflight: boolean;
  audience: PlanAudience;
  phases: Step[][];
}

const shaped = ({ name, preflight, audience, phases }: PlanShape): Plan => ({
  name,
  label: `verify:${name}`,
  preflight,
  audience,
  phases,
});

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

function slowStep(mergeBase: string | null | undefined): Step {
  if (mergeBase === null || mergeBase === undefined) return vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']);
  return vitest('slow', [...SLOW_CONFIG, '--changed', mergeBase, '--passWithNoTests']);
}

interface BuildDecision {
  build: boolean;
  note: string;
}

function decideBuild(config: VerifyConfig, changes: Changes): BuildDecision {
  const { mergeBase = null, paths = [], pushedRefs = [] } = changes;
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

function pushPhases(config: VerifyConfig, changes: Changes): { phases: Step[][]; notes: string[] } {
  const decision = decideBuild(config, changes);
  const phases = [...ALL_PHASES(), [slowStep(changes.mergeBase)], [MUTATION]];
  if (decision.build && config.buildScript !== null) phases.push([buildStep(config.buildScript)], [BUILD_TESTS]);
  const { baseBranch } = config;
  const noBase =
    changes.mergeBase === null
      ? [
          `no merge-base with ${baseBranch} (no origin/${baseBranch} or ${baseBranch} ref in this checkout, or no shared history): running the whole slow lane`,
        ]
      : [];
  return { phases, notes: [...noBase, decision.note] };
}

type CiPlanName = 'static' | 'unit' | 'nightly' | 'build';

const isCiPlan = (name: PlanName): name is CiPlanName =>
  name === 'static' || name === 'unit' || name === 'nightly' || name === 'build';

function ciBuildPhases(buildScript: string | null): Step[][] {
  return buildScript === null ? [] : [[buildStep(buildScript)], [BUILD_TESTS]];
}

function ciPlan(name: CiPlanName, config: VerifyConfig): Plan {
  const phases = {
    static: STATIC_PHASES,
    unit: () => [[vitest('fast', [])]],
    nightly: NIGHTLY_PHASES,
    build: () => ciBuildPhases(config.buildScript),
  }[name];
  return shaped({ name, preflight: false, audience: 'ci', phases: phases() });
}

function basePlan(name: PlanName, config: VerifyConfig, changes: Changes): { plan: Plan; notes: string[] } {
  if (isCiPlan(name)) return { plan: ciPlan(name, config), notes: [] };
  switch (name) {
    case 'quick': {
      const phases = [[LINT_FAST, FORMAT, TYPECHECK, vitest('fast', ['--changed'])]];
      return { plan: shaped({ name, preflight: false, audience: 'developer', phases }), notes: [] };
    }
    case 'commit': {
      const phases = [[LINT_STAGED], [ARCHGATE_CHANGED_ADRS, DOCS, TYPECHECK, vitest('fast', ['--changed'])]];
      return { plan: shaped({ name, preflight: true, audience: 'developer', phases }), notes: [] };
    }
    case 'all':
      return { plan: shaped({ name, preflight: true, audience: 'developer', phases: ALL_PHASES() }), notes: [] };
    case 'push': {
      const { phases, notes } = pushPhases(config, changes);
      return { plan: shaped({ name, preflight: true, audience: 'developer', phases }), notes };
    }
  }
}

const CLASSIFIED_PLANS: ReadonlySet<PlanName> = new Set<PlanName>(['commit', 'push', 'static', 'unit', 'build']);

function activeLanes(name: PlanName, paths: readonly string[] | undefined, docsGlobs: readonly string[]) {
  const classifies = CLASSIFIED_PLANS.has(name) && paths !== undefined;
  return classifies && changeKind(paths, docsGlobs).docsOnly ? new Set<LaneId>(['always', 'docs']) : 'all';
}

function withExtraSteps(plan: Plan, name: PlanName, config: VerifyConfig): Plan {
  const extra = config.extraSteps.filter((step) => step.plans.includes(name));
  if (extra.length === 0) return plan;
  const phases = plan.phases.map((phase) => [...phase]);
  for (const { phase, name: stepName, command, args, lane } of extra) {
    const index = (phase ?? Math.max(phases.length, 1)) - 1;
    phases[index] = [...(phases[index] ?? []), { name: stepName, command, args, lane }];
  }
  return { ...plan, phases: phases.filter((phase) => phase.length > 0) };
}

export function planFor(name: PlanName, config: VerifyConfig, changes: Changes = {}): PlanResult {
  const { plan: base, notes } = basePlan(name, config, changes);
  const lanes = activeLanes(name, changes.paths, config.docsGlobs);
  const plan = withExtraSteps(base, name, config);
  if (lanes === 'all') return { plan, notes };
  const phases = plan.phases
    .map((phase) => phase.filter((step) => lanes.has(step.lane)))
    .filter((phase) => phase.length > 0);
  return { plan: { ...plan, phases }, notes: [...notes, 'docs-only change: running the docs lane only'] };
}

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
