import type { Change, PackPlan } from '@hancrafted/adr/contract';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Facts } from './facts.types.ts';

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
  | 'markdown-harness'
  | 'agent-docs'
  | 'claude-settings'
  | 'skills'
  | 'github-ci'
  | 'trivy';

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
  | { kind: 'writeFile'; path: string; contents: string; overwrite: boolean }
  | { kind: 'mergePackageJson'; patch: PackageJsonPatch }
  | { kind: 'appendLines'; path: string; lines: string[] }
  | { kind: 'mergeJson'; path: string; patch: JsonObject }
  | { kind: 'managedBlock'; path: string; body: string; comment: 'html' | 'hash'; name?: string }
  | { kind: 'installDeps'; dev: string[] }
  | { kind: 'runCommand'; command: string; args: string[]; writes?: string[] }
  | { kind: 'normalizeLineEndings'; dir: string }
  | { kind: 'symlink'; path: string; target: string }
  | { kind: 'remove'; path: string }
  | { kind: 'ensureLabels'; labels: Label[] }
  | { kind: 'notice'; message: string };

export type CleanCodeRuleId = 'complexity' | 'max-lines-per-function' | 'max-params' | 'max-depth' | 'max-lines';

export type HuskyHook = 'pre-commit' | 'pre-push';

export interface Answers {
  integrations: IntegrationId[];
  archgate?: { packs: string[] };
  oxlint?: { rules: CleanCodeRuleId[] };
  husky?: { hooks: HuskyHook[] };
}

export interface Bundle {
  readonly packs: PackPlan;
  readonly adrSync: readonly Change[];
  readonly agentDocs: Readonly<Record<string, string>>;
  readonly skillsLock: string;
}

export interface Target {
  cwd: AbsolutePath;
  facts: Facts;
  yes: boolean;
  version: string;
  bundle: Bundle;
}

export interface Ctx extends Target {
  selected: IntegrationId[];
  answers: Answers;
  packs: string[];
}

export interface Integration {
  id: IntegrationId;
  label: string;
  plan(ctx: Ctx): Action[];
}
