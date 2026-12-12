import type { Frontmatter, Unreadable } from '../../../foundation/read-corpus.ts';
import type { ModuleCheck } from '../../../response-contract/index.ts';
import type { FrontmatterRule } from '../../section.ts';
import type { FrontmatterViolation } from './violation.types.ts';

export type FrontmatterMapping = Record<string, unknown>;

export interface AddressSite {
  field: string;
  present: boolean;
  value: unknown;
}

export type AddressResolution =
  | { kind: 'vacuous' }
  | { kind: 'shape-mismatch' }
  | { kind: 'sites'; sites: readonly AddressSite[] };

export interface GovernedFile {
  path: string;
  rule: FrontmatterRule;
}

export interface GovernedSource {
  path: string;
  rule: FrontmatterRule;
  frontmatter: Frontmatter;
}

export type CorpusCheck = { kind: 'checked'; result: ModuleCheck<FrontmatterViolation> } | Unreadable;
