import type { CatalogAdr, Pack, RetirePolicy } from '../catalog/catalog.types.ts';

export interface DesiredFile {
  readonly path: string;
  readonly text: string;
}

export interface DesiredLink {
  readonly path: string;
  readonly target: string;
  readonly adr: string;
}

export interface Desired {
  readonly files: readonly DesiredFile[];
  readonly domains: Readonly<Record<string, string>>;
  readonly links: readonly DesiredLink[];
  readonly retire: RetirePolicy;
  readonly unscopedLinks: readonly string[];
}

export type LinkState = 'missing' | 'other' | 'wrong' | 'ok';

export interface Observed {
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
  | { readonly kind: 'link'; readonly path: string; readonly target: string; readonly why: Exclude<LinkState, 'ok'> };

export interface PackPlan {
  readonly optional: readonly Pack[];
  readonly selected: readonly Pack[];
  readonly adrs: readonly CatalogAdr[];
  readonly desired: Desired;
}
