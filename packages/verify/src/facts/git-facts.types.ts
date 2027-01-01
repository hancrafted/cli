import type { AbsolutePath } from '@hancrafted/kernel';

import type { PlanName } from '../plan/plan.types.ts';

export interface ChangeRequest {
  name: PlanName;
  cwd: AbsolutePath;
  baseBranch: string;
}

export interface GitCommand {
  args: string[];
  variables?: Readonly<Record<string, string>>;
  input?: string;
}
