import type { OutlineHeading } from '../document/document.types.ts';
import type { Listing, WalkedSpine } from './body-check.types.ts';
import type { BodyStructureViolation } from './violation.types.ts';

export function levelViolations(
  maxLevel: number | undefined,
  outline: readonly OutlineHeading[],
): readonly BodyStructureViolation[] {
  if (maxLevel === undefined) return [];
  const counts = new Map<number, number>();
  for (const heading of outline) {
    if (heading.level > maxLevel) counts.set(heading.level, (counts.get(heading.level) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([left], [right]) => left - right)
    .map(([level, found]) => ({
      violation: 'BODY_STRUCTURE__LEVEL_TOO_DEEP',
      level,
      found,
      requirement: { maxLevel },
    }));
}

function defines({ start, spine }: WalkedSpine, position: number, heading: OutlineHeading): boolean {
  const relative = position - start;
  return relative >= 0 && relative < spine.outline.length && spine.matchers.some((matches) => matches(heading));
}

export function unlistedViolations(
  { closed, spines }: Listing,
  outline: readonly OutlineHeading[],
): readonly BodyStructureViolation[] {
  if (!closed) return [];
  return outline.flatMap((heading, position): readonly BodyStructureViolation[] =>
    spines.some((walked) => defines(walked, position, heading))
      ? []
      : [
          {
            violation: 'BODY_STRUCTURE__HEADING_UNDEFINED',
            level: heading.level,
            content: heading.content,
            requirement: { unknownHeadings: 'forbidden' },
          },
        ],
  );
}
