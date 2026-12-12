import { isCorpusPath } from '../foundation/corpus-membership.ts';
import { normalisePath } from '../foundation/lib/tree/path-shape.pure.ts';
import type { ModuleClaim } from '../response-contract/index.ts';
import { candidateClaims } from './lib/query/candidates.pure.ts';
import type { BodyStructureRequirements } from './lib/query/requirements.types.ts';
import type { BodyStructureConfig } from './section.ts';

export function queryPath(
  path: string,
  section: BodyStructureConfig | undefined,
): readonly ModuleClaim<BodyStructureRequirements>[] {
  const normalised = normalisePath(path);
  if (!isCorpusPath(normalised)) return [];
  return candidateClaims(normalised, section?.rules ?? []);
}
