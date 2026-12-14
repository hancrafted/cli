import type { Label } from '../plan/plan.types.ts';
import type { Digester } from './digest.types.ts';
import type { Digest } from './part.types.ts';

const byName = (left: Label, right: Label): number => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0);

export const labelsDigest = (labels: readonly Label[], digest: Digester): Digest | undefined =>
  labels.length === 0 ? undefined : digest(JSON.stringify([...labels].sort(byName)));
