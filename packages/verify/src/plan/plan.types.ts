import type { PLAN_NAMES } from './plan-names.pure.ts';

export type PlanName = (typeof PLAN_NAMES)[number];

export type LaneId = 'always' | 'docs' | 'code' | 'slow' | 'build' | 'mutation';

export type BinNeed = 'lint-staged-config' | 'typescript-input' | 'archgate-project';

export type Requirement = { script: string } | { bin: string; needs?: BinNeed } | { file: string };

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
  failureHint?: string;
  outputs?: string[];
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
  warning?: string;
}

export interface ExtraStep {
  name: string;
  command: string;
  args: string[];
  plans: PlanName[];
  lane: LaneId;
  phase?: number;
  outputs?: string[];
  showOutput?: true;
}

export interface MutationSettings {
  minScore: number;
  timeBudgetSeconds: number;
}

export interface VerifyConfig {
  baseBranch: string;
  buildScript: string | null;
  buildGlobs: string[];
  extraSteps: ExtraStep[];
  hooks: string[];
  docsGlobs: string[];
  testBudgetMilliseconds: number;
  mutation: MutationSettings;
}

export interface StagedChanges {
  kind: 'staged';
  paths: readonly string[];
}

export interface SinceBase {
  kind: 'sinceBase';
  mergeBase: string | null;
  paths: readonly string[];
  pushedRefs: readonly string[];
}

export type Changes = { kind: 'none' } | StagedChanges | SinceBase;
