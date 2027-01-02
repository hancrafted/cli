import type { PackPlan } from '@hancrafted/adr/contract';
import type { PlanName } from '@hancrafted/verify/contract';

import type { ConfigChoice } from '../config/config-choices.types.ts';
import type { Facts } from '../detect/facts.types.ts';

export type IntegrationId =
  | 'archgate'
  | 'oxlint'
  | 'oxfmt'
  | 'vitest'
  | 'verify'
  | 'husky'
  | 'knip'
  | 'fallow'
  | 'mutation'
  | 'markdown'
  | 'agent-docs'
  | 'claude-settings'
  | 'skills'
  | 'github-ci'
  | 'nightly'
  | 'trivy'
  | 'dependabot'
  | 'evals-manual'
  | 'evals';

export interface PackageJsonPatch {
  scripts?: Record<string, string>;
}

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;

export interface JsonObject {
  [key: string]: JsonValue;
}

export interface Label {
  name: string;
  color: string;
  description: string;
}

export type Action =
  | {
      kind: 'writeFile';
      path: string;
      contents: string;
      overwrite: boolean;
      choices?: readonly ConfigChoice[];
      adds?: readonly string[];
    }
  | { kind: 'mergePackageJson'; patch: PackageJsonPatch }
  | { kind: 'appendLines'; path: string; lines: string[] }
  | { kind: 'mergeJson'; path: string; patch: JsonObject; replacing?: JsonObject }
  | { kind: 'managedBlock'; path: string; body: string; comment: 'html' | 'hash'; name?: string }
  | { kind: 'installDeps'; dev: string[] }
  | { kind: 'runCommand'; command: string; args: string[]; writes?: string[]; keepsScripts?: readonly string[] }
  | { kind: 'normalizeLineEndings'; dir: string }
  | { kind: 'symlink'; path: string; target: string }
  | { kind: 'handOff'; path: string; pointer?: string }
  | { kind: 'remove'; path: string }
  | { kind: 'ensureLabels'; labels: Label[] }
  | { kind: 'notice'; message: string };

export type CleanCodeRuleId = 'complexity' | 'max-lines-per-function' | 'max-params' | 'max-depth' | 'max-lines';

export type HuskyHook = 'pre-commit' | 'pre-push';

export type GitHookPlans = Readonly<Record<HuskyHook, PlanName | false>>;

export interface CiBinary {
  command: string;
  path: string;
}

export interface Answers {
  integrations: IntegrationId[];
  ciBinary?: CiBinary;
  archgate?: { packs: string[] };
  oxlint?: { rules: CleanCodeRuleId[] };
  husky?: { hooks: HuskyHook[]; plans?: GitHookPlans };
  suiteFolders?: readonly string[];
}

export interface AdrSyncRecords {
  readonly paths: readonly string[];
  readonly domains: readonly string[];
}

export interface Bundle {
  readonly packs: PackPlan;
  readonly adrSyncRecords: AdrSyncRecords;
  readonly agentDocs: Readonly<Record<string, string>>;
  readonly skillsLock: string;
  readonly graderKit: Readonly<Record<string, string>>;
}

export interface PlanInput {
  readonly answers: Answers;
  readonly facts: Facts;
  readonly bundle: Bundle;
  readonly version: string;
  readonly npmPlaceholders: JsonObject;
}

export interface Integration {
  id: IntegrationId;
  label: string;
  plan(input: PlanInput): Action[];
}
