import type { HeadingEntry } from '../../section.ts';
import type { OutlineHeading, OutlineSection } from '../document/document.types.ts';
import type { EntryLocator } from './violation.types.ts';

export type HeadingMatcher = (heading: OutlineHeading) => boolean;

export interface Spine {
  entries: readonly HeadingEntry[];
  matchers: readonly HeadingMatcher[];
  outline: readonly OutlineHeading[];
}

export interface EntryFinding {
  claimed: number | undefined;
  repeats: readonly number[];
  misplaced: boolean;
}

export interface Walk {
  findings: readonly EntryFinding[];
  leftovers: ReadonlyMap<number, number>;
}

export interface WalkedSpine {
  prefix: readonly number[];
  under?: string;
  start: number;
  spine: Spine;
  walk: Walk;
}

export interface Listing {
  closed: boolean;
  spines: readonly WalkedSpine[];
}

export interface Placement {
  entry: HeadingEntry;
  locator: EntryLocator;
  sections: readonly OutlineSection[];
}
