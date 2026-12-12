import { dialectPattern } from '../../../foundation/lib/config/pattern-dialect.pure.ts';
import type { HeadingEntry } from '../../section.ts';
import type { OutlineHeading } from '../document/document.types.ts';
import type { EntryFinding, HeadingMatcher, Spine, Walk } from './body-check.types.ts';

interface WalkState {
  cursor: number;
  taken: Set<number>;
}

function positions(count: number): readonly number[] {
  return Array.from({ length: count }, (_, position) => position);
}

export function matcherFor(entry: HeadingEntry): HeadingMatcher {
  const pattern = entry.pattern === undefined ? undefined : dialectPattern(entry.pattern);
  const titles = entry.allowed?.map(({ title }) => title);
  return (heading) =>
    heading.level === entry.level &&
    (pattern === undefined || pattern.test(heading.content)) &&
    (titles === undefined || titles.includes(heading.content));
}

export function claimedPositions({ claimed, repeats }: EntryFinding): readonly number[] {
  return claimed === undefined ? repeats : [claimed];
}

function walkHeading(spine: Spine, index: number, state: WalkState): EntryFinding {
  const matches = spine.matchers[index] as HeadingMatcher;
  const free = (position: number): boolean =>
    !state.taken.has(position) && matches(spine.outline[position] as OutlineHeading);
  const claimed = positions(spine.outline.length).find((position) => position >= state.cursor && free(position));
  if (claimed === undefined) {
    return { claimed, repeats: [], misplaced: positions(state.cursor).some(free) };
  }
  state.taken.add(claimed);
  state.cursor = claimed + 1;
  return { claimed, repeats: [], misplaced: false };
}

function walkEnumeration(spine: Spine, index: number, state: WalkState): EntryFinding {
  const matches = spine.matchers[index] as HeadingMatcher;
  const later = spine.matchers.slice(index + 1);
  const yielded = (position: number): boolean =>
    later.some((match) => match(spine.outline[position] as OutlineHeading));
  const boundary = positions(spine.outline.length).find((position) => position >= state.cursor && yielded(position));
  const repeats = positions(boundary ?? spine.outline.length).filter(
    (position) =>
      position >= state.cursor && !state.taken.has(position) && matches(spine.outline[position] as OutlineHeading),
  );
  repeats.forEach((position) => state.taken.add(position));
  state.cursor = (repeats.at(-1) ?? state.cursor - 1) + 1;
  return { claimed: undefined, repeats, misplaced: false };
}

export function walkSpine(spine: Spine): Walk {
  const { entries, outline } = spine;
  const state: WalkState = { cursor: 0, taken: new Set() };
  const findings = entries.map((entry, index) =>
    entry.purpose === 'enumeration' ? walkEnumeration(spine, index, state) : walkHeading(spine, index, state),
  );
  const untaken = positions(outline.length).filter((position) => !state.taken.has(position));
  return { findings, leftovers: leftoversPerEntry(spine, findings, untaken) };
}

function ownerOf(spine: Spine, findings: readonly EntryFinding[], heading: OutlineHeading): number | undefined {
  const matching = spine.entries.flatMap((entry, index) =>
    spine.matchers[index]?.(heading) === true ? [{ entry, index }] : [],
  );
  const repeated = matching.find(
    ({ entry, index }) => entry.purpose === 'heading' && findings[index]?.claimed !== undefined,
  );
  return (repeated ?? matching.find(({ entry }) => entry.purpose === 'enumeration'))?.index;
}

function leftoversPerEntry(
  spine: Spine,
  findings: readonly EntryFinding[],
  leftovers: readonly number[],
): ReadonlyMap<number, number> {
  const given = new Map<number, number>();
  for (const position of leftovers) {
    const owner = ownerOf(spine, findings, spine.outline[position] as OutlineHeading);
    if (owner !== undefined) given.set(owner, (given.get(owner) ?? 0) + 1);
  }
  return given;
}
