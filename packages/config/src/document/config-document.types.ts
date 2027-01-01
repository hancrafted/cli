import type { Document, ParsedNode } from 'yaml';

import type { ConfigKey } from '../section/section.types.ts';

export type Parsed = Document.Parsed<ParsedNode>;

export interface Mistake {
  readonly offset: number;
  readonly wayOut: string;
}

export interface LocatedMistake {
  readonly line: number;
  readonly wayOut: string;
}

export type ConfigValues = Readonly<Record<string, unknown>>;

export interface ConfigDocument {
  readonly kind: 'parsed';
  readonly values: ConfigValues;
  readonly root: ParsedNode | null;
  readonly lineOf: (key: ConfigKey) => number;
}

export interface BrokenDocument {
  readonly kind: 'broken';
  readonly mistakes: readonly LocatedMistake[];
}
