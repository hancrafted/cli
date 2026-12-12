export type Frontmatter =
  | { kind: 'absent' }
  | { kind: 'unterminated' }
  | { kind: 'unparseable' }
  | { kind: 'mapping'; data: Record<string, unknown> };

export interface ParsedDocument {
  readonly frontmatter: Frontmatter;
  readonly body: string;
}

export interface CorpusDocument extends ParsedDocument {
  readonly path: string;
}

export interface Unreadable {
  readonly kind: 'unreadable';
  readonly path: string;
}

export type CorpusRead = { kind: 'read'; documents: readonly CorpusDocument[] } | Unreadable;
