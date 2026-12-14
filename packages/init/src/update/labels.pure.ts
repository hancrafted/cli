import type { Label } from '../plan/plan.types.ts';
import type { Digester } from './digest.types.ts';
import type { LabelsStatus } from './labels.types.ts';
import type { LabelsRecord } from './manifest.types.ts';
import type { Digest } from './part.types.ts';

const byName = (left: Label, right: Label): number => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0);

export const labelsDigest = (labels: readonly Label[], digest: Digester): Digest | undefined =>
  labels.length === 0 ? undefined : digest(JSON.stringify([...labels].sort(byName)));

export function labelsStatus(wanted: Digest | undefined, recorded: LabelsRecord | undefined): LabelsStatus {
  if (wanted === undefined || recorded === wanted) return 'settled';
  return typeof recorded === 'object' && recorded.pending === wanted ? 'retry' : 'due';
}

export const labelsRecord = (wanted: Digest | undefined, created: boolean): LabelsRecord | undefined =>
  wanted === undefined || created ? wanted : { pending: wanted };
