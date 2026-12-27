import type { Frontmatter } from '../../../foundation/read-corpus.ts';
import type { IndexRefusal } from '../../../response-contract/index.ts';

export interface EntrySource {
  readonly path: string;
  readonly fallbackText: string;
  readonly target: string;
  readonly frontmatter: Frontmatter;
}

export type EntryOutcome =
  | { readonly kind: 'entry'; readonly line: string }
  | { readonly kind: 'refused'; readonly refusals: readonly IndexRefusal[] };

export type TextFault = Readonly<Omit<IndexRefusal, 'path'>>;

export interface CopiedText {
  readonly text: string | undefined;
  readonly faults: readonly TextFault[];
}
