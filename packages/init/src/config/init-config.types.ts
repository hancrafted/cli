import type { EditConfig } from '@hancrafted/kernel';

import type { ZoneSpec } from '../detect/facts.types.ts';
import type { CiBinary, CleanCodeRuleId, GitHookPlans, IntegrationId } from '../plan/plan.types.ts';

export interface InitSettings {
  readonly integrations: readonly IntegrationId[] | undefined;
  readonly lintRules: readonly CleanCodeRuleId[] | undefined;
  readonly ciBinary: CiBinary | undefined;
}

export interface InitConfig {
  readonly path: string;
  readonly text: string | undefined;
  readonly settings: InitSettings;
  readonly pinnedVersion: string | undefined;
  readonly baseBranch: string | undefined;
  readonly zones: Readonly<Record<string, ZoneSpec>>;
  readonly packs: readonly string[] | undefined;
  readonly gitHooks: GitHookPlans | undefined;
  readonly governedFolders: readonly string[] | undefined;
  readonly suiteFolders: readonly string[] | undefined;
  readonly editConfig: EditConfig;
}
