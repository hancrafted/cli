import { hasLabel } from '../triage/field-labels.pure.ts';
import { settableStateLabels } from '../evidence/state-labels.pure.ts';
import { settableLabels } from '../triage/label-plan.pure.ts';
import type { Triage } from './issue-command.types.ts';
import { missingLabelProblem } from './missing-label.pure.ts';

export async function missingLabelProblems({ config, tracked }: Triage, write: boolean): Promise<readonly string[]> {
  const wanted = [...settableLabels(config), ...settableStateLabels(config)];
  if (!write || tracked === undefined || wanted.length === 0) return [];
  const { repository } = tracked.tracker;
  const known = await tracked.tracker.labels();
  return wanted.filter((label) => !hasLabel(known, label)).map((label) => missingLabelProblem(label, repository));
}
