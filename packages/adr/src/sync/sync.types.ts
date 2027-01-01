import type { CatalogAdr, Pack, RetirePolicy } from '../catalog/catalog.types.ts';

export interface DesiredFile {
  readonly path: string;
  readonly text: string;
}

export interface DesiredLink {
  readonly path: string;
  readonly target: string;
}

export interface Desired {
  readonly files: readonly DesiredFile[];
  readonly seeds: readonly DesiredFile[];
  readonly domains: Readonly<Record<string, string>>;
  readonly links: readonly DesiredLink[];
  readonly retire: RetirePolicy;
  readonly unscopedLinks: readonly string[];
  readonly droppedDomains: readonly string[];
}

export type LinkState = 'missing' | 'other' | 'wrong' | 'ok';

export interface Unreadable {
  readonly path: string;
  readonly reason: string;
}

export interface Observed {
  readonly unreadable: readonly Unreadable[];
  readonly texts: Readonly<Record<string, string | undefined>>;
  readonly config: Readonly<Record<string, unknown>> | undefined;
  readonly adrFolder: readonly string[];
  readonly links: Readonly<Record<string, LinkState>>;
  readonly ruleLinks: readonly string[];
}

export type Change =
  | { readonly kind: 'write'; readonly path: string; readonly text: string; readonly why: 'missing' | 'differs' }
  | { readonly kind: 'config'; readonly path: string; readonly text: string }
  | { readonly kind: 'delete'; readonly path: string }
  | { readonly kind: 'unlink'; readonly path: string }
  | { readonly kind: 'link'; readonly path: string; readonly target: string; readonly why: 'missing' | 'wrong' };

export interface Conflict {
  readonly path: string;
}

export interface SyncPlan {
  readonly changes: readonly Change[];
  readonly conflicts: readonly Conflict[];
}

export interface PackPlan {
  readonly optional: readonly Pack[];
  readonly selected: readonly Pack[];
  readonly adrs: readonly CatalogAdr[];
  readonly desired: Desired;
}

export type ProjectPlace =
  | { readonly kind: 'root' }
  | { readonly kind: 'inside'; readonly root: string }
  | { readonly kind: 'none' };

export interface ProjectConfig {
  readonly kind: 'config';
  readonly text: string | undefined;
  readonly packs: readonly string[] | undefined;
}

export type ProjectConfigRead = ProjectConfig | { readonly kind: 'unreadable'; readonly input: Unreadable };

export type InputRead =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'missing' }
  | { readonly kind: 'unreadable'; readonly input: Unreadable };

export interface OpenChoice {
  readonly requested: readonly string[];
  readonly unchosen: readonly Pack[];
}

export interface ChoiceRecord {
  readonly path: string;
  readonly text: string;
  readonly packs: readonly string[];
}
