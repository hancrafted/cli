import type { BlockKind, OutlineSection } from '../document/document.types.ts';
import type { Placement } from './body-check.types.ts';
import type { BodyStructureViolation } from './violation.types.ts';

function countsByKind(blocks: readonly BlockKind[]): ReadonlyMap<BlockKind, number> {
  const counts = new Map<BlockKind, number>();
  for (const kind of blocks) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return counts;
}

function sectionViolations(
  { entry, locator }: Placement,
  allowed: readonly BlockKind[],
  { heading, blocks }: OutlineSection,
): readonly BodyStructureViolation[] {
  return [...countsByKind(blocks)]
    .filter(([kind]) => !allowed.includes(kind))
    .map(([kind, found]) => ({
      violation: 'BODY_STRUCTURE__BLOCK_KIND_NOT_ALLOWED',
      ...locator,
      content: heading.content,
      kind,
      found,
      requirement: entry,
    }));
}

export function contentViolations(placements: readonly Placement[]): readonly BodyStructureViolation[] {
  return placements.flatMap((placement) => {
    const { mayHold } = placement.entry;
    return mayHold === undefined
      ? []
      : placement.sections.flatMap((section) => sectionViolations(placement, mayHold, section));
  });
}
