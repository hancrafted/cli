import type { AbsolutePath } from '@hancrafted/kernel';
import type { Label } from '../plan/plan.types.ts';

export interface LabelTracker {
  listLabels(cwd: AbsolutePath): Promise<string[] | undefined>;
  createLabel(cwd: AbsolutePath, label: Label): Promise<void>;
}

export interface LabelTarget {
  cwd: AbsolutePath;
  dryRun: boolean;
  tracker?: LabelTracker;
  log: (message: string) => void;
}
