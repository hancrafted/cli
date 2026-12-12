import type { HeadingEntry } from '../../section.ts';
import type { OutlineHeading } from '../document/document.types.ts';
import type { EntryFinding, WalkedSpine } from './body-check.types.ts';
import { claimedPositions, matcherFor, walkSpine } from './spine-walk.pure.ts';

interface Stretch extends Pick<WalkedSpine, 'prefix' | 'under' | 'start'> {
  entries: readonly HeadingEntry[];
  end: number;
}

export function endOfHeadingsUnder(outline: readonly OutlineHeading[], position: number): number {
  const { level } = outline[position] as OutlineHeading;
  const next = outline.findIndex((heading, index) => index > position && heading.level <= level);
  return next === -1 ? outline.length : next;
}

function walkStretch(outline: readonly OutlineHeading[], stretch: Stretch): WalkedSpine {
  const { entries, end, ...place } = stretch;
  const spine = { entries, matchers: entries.map(matcherFor), outline: outline.slice(place.start, end) };
  return { ...place, spine, walk: walkSpine(spine) };
}

function nestedStretches(outline: readonly OutlineHeading[], walked: WalkedSpine): readonly Stretch[] {
  const { spine, walk, start, prefix } = walked;
  return spine.entries.flatMap((entry, index) => {
    const nested = entry.headings;
    if (nested === undefined) return [];
    return claimedPositions(walk.findings[index] as EntryFinding).map((relative) => {
      const position = start + relative;
      const { content } = outline[position] as OutlineHeading;
      return {
        entries: nested,
        prefix: [...prefix, index],
        under: content,
        start: position + 1,
        end: endOfHeadingsUnder(outline, position),
      };
    });
  });
}

function walkFrom(outline: readonly OutlineHeading[], stretch: Stretch): readonly WalkedSpine[] {
  const walked = walkStretch(outline, stretch);
  return [walked, ...nestedStretches(outline, walked).flatMap((child) => walkFrom(outline, child))];
}

export function walkNested(
  entries: readonly HeadingEntry[],
  outline: readonly OutlineHeading[],
): readonly WalkedSpine[] {
  return walkFrom(outline, { entries, prefix: [], start: 0, end: outline.length });
}
