import type { SlotPriority } from '@hancrafted/kernel';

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
  priority: SlotPriority;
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

export type GitHook = 'pre-commit' | 'pre-push';

export interface PlanPosition {
  readonly plan: PlanName;
  readonly phase: number;
  readonly args?: readonly string[];
}

export interface OwnStep {
  readonly command: string;
  readonly args: readonly string[];
  readonly lane: LaneId;
  readonly runsIn: readonly PlanPosition[];
  readonly outputFiles: readonly string[];
  readonly showOutput: boolean;
}

export interface BuildSettings {
  readonly script: string;
  readonly inputFiles: readonly string[];
}

export interface MutationSettings {
  readonly minScorePercent: number;
  readonly timeBudgetSeconds: number;
}

export interface VerifySettings {
  readonly gitHooks: Readonly<Record<GitHook, PlanName | false>>;
  readonly requiredHooks: readonly GitHook[];
  readonly testBudgetMilliseconds: number;
  readonly build: BuildSettings | undefined;
  readonly mutation: MutationSettings;
  readonly steps: Readonly<Record<string, OwnStep>>;
}

export interface VerifyConfig extends VerifySettings {
  readonly baseBranch: string;
  readonly documentFiles: readonly string[];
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
