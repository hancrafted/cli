import type { BodyStructureRule } from '../../section.ts';
import type { OutlineSection } from '../document/document.types.ts';
import { sectionsOf } from '../document/outline.pure.ts';
import { closesSpine } from '../section/spine-closure.pure.ts';
import type { EntryFinding, Placement, Walk, WalkedSpine } from './body-check.types.ts';
import { contentViolations } from './content-violations.pure.ts';
import { walkNested } from './nested-walk.pure.ts';
import { levelViolations, unlistedViolations } from './outline-violations.pure.ts';
import { claimedPositions } from './spine-walk.pure.ts';
import type { BodyStructureViolation, EntryLocator } from './violation.types.ts';

function headingViolations(
  { entry, locator }: Placement,
  finding: EntryFinding,
  repeats: number,
): readonly BodyStructureViolation[] {
  if (finding.claimed === undefined) {
    if (finding.misplaced)
      return [{ violation: 'BODY_STRUCTURE__HEADING_OUT_OF_ORDER', ...locator, requirement: entry }];
    if (entry.presence === 'optional') return [];
    return [{ violation: 'BODY_STRUCTURE__HEADING_MISSING', ...locator, requirement: entry }];
  }
  if (repeats === 0) return [];
  return [{ violation: 'BODY_STRUCTURE__HEADING_REPEATED', ...locator, found: 1 + repeats, requirement: entry }];
}

function enumerationViolations(
  { entry, locator }: Placement,
  found: number,
  outside: number,
): readonly BodyStructureViolation[] {
  const violations: BodyStructureViolation[] = [];
  if (outside > 0)
    violations.push({ violation: 'BODY_STRUCTURE__HEADING_OUT_OF_ORDER', ...locator, requirement: entry });
  if (entry.minCount !== undefined && found < entry.minCount) {
    violations.push({ violation: 'BODY_STRUCTURE__ENUMERATION_BELOW_MINIMUM', ...locator, found, requirement: entry });
  }
  if (entry.maxCount !== undefined && found > entry.maxCount) {
    violations.push({ violation: 'BODY_STRUCTURE__ENUMERATION_ABOVE_MAXIMUM', ...locator, found, requirement: entry });
  }
  return violations;
}

function locatorOf({ prefix, under }: WalkedSpine, index: number): EntryLocator {
  return { entry: [...prefix, index], ...(under === undefined ? {} : { under }) };
}

function spineViolations(walk: Walk, placements: readonly Placement[]): readonly BodyStructureViolation[] {
  return placements.flatMap((placement, index) => {
    const finding = walk.findings[index] as EntryFinding;
    const leftover = walk.leftovers.get(index) ?? 0;
    return placement.entry.purpose === 'heading'
      ? headingViolations(placement, finding, leftover)
      : enumerationViolations(placement, finding.repeats.length + leftover, leftover);
  });
}

function placementsOf(walked: WalkedSpine, sections: readonly OutlineSection[]): readonly Placement[] {
  const { spine, walk, start } = walked;
  return spine.entries.map((entry, index) => ({
    entry,
    locator: locatorOf(walked, index),
    sections: claimedPositions(walk.findings[index] as EntryFinding).map(
      (position) => sections[start + position] as OutlineSection,
    ),
  }));
}

export function bodyViolations(rule: BodyStructureRule, body: string): readonly BodyStructureViolation[] {
  const sections = sectionsOf(body);
  const outline = sections.map(({ heading }) => heading);
  const spines = walkNested(rule.headings ?? [], outline);
  const placed = spines.map((walked) => ({ walk: walked.walk, placements: placementsOf(walked, sections) }));
  return [
    ...levelViolations(rule.maxLevel, outline),
    ...unlistedViolations({ closed: closesSpine(rule), spines }, outline),
    ...placed.flatMap(({ walk, placements }) => spineViolations(walk, placements)),
    ...contentViolations(placed.flatMap(({ placements }) => placements)),
  ];
}
