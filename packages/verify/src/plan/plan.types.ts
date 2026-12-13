export type PlanName = 'quick' | 'commit' | 'all' | 'push' | 'static' | 'unit' | 'nightly' | 'build';

export type LaneId = 'always' | 'docs' | 'code' | 'slow' | 'build' | 'mutation';

export type Requirement = { script: string } | { bin: string } | { file: string };

export interface TestRun {
  suite: 'fast' | 'slow' | 'build';
}

export interface Step {
  name: string;
  command: string;
  args: string[];
  lane: LaneId;
  requires?: Requirement;
  showOutput?: true;
  test?: TestRun;
  beforeSnapshot?: true;
}

export type PlanAudience = 'ci' | 'developer';

export interface Plan {
  name: PlanName;
  label: string;
  preflight: boolean;
  audience: PlanAudience;
  phases: Step[][];
}

export interface VitestJsonReport {
  testResults: readonly {
    name: string;
    assertionResults: readonly { fullName: string; duration?: number | null }[];
  }[];
}

export interface StepRun {
  code: number;
  output: string;
  milliseconds: number;
  timeoutScale: number;
  report?: VitestJsonReport;
}

export interface ExtraStep {
  name: string;
  command: string;
  args: string[];
  plans: PlanName[];
  lane: LaneId;
  phase?: number;
}

export interface MutationSettings {
  minScore: number;
  timeBudgetSeconds: number;
}

export interface VerifyConfig {
  baseBranch: string;
  packageGlob: readonly string[];
  buildScript: string | null;
  buildGlobs: string[];
  extraSteps: ExtraStep[];
  hooks: string[];
  docsGlobs: string[];
  testBudgetMilliseconds: number;
  mutation: MutationSettings;
}

export interface Changes {
  paths?: readonly string[];
  mergeBase?: string | null;
  pushedRefs?: readonly string[];
}
