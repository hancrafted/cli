import type { Frontmatter } from '../../../foundation/read-corpus.ts';

export interface EntrySource {
  readonly path: string;
  readonly fallbackText: string;
  readonly target: string;
  readonly frontmatter: Frontmatter;
}

export type EntryOutcome =
  | { readonly kind: 'entry'; readonly line: string }
  | { readonly kind: 'refused'; readonly causes: readonly string[] };

export interface CopiedText {
  readonly text: string | undefined;
  readonly causes: readonly string[];
}
