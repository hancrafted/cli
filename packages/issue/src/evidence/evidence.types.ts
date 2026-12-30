export interface Check {
  readonly script: string;
  readonly covers: string;
}

export interface NoCheck {
  readonly none: string;
}

export interface Gone {
  readonly quote: string;
  readonly script: string;
}

export interface Wanted {
  readonly quote: string;
  readonly source: string;
}

export interface Contradiction {
  readonly path: string;
  readonly quote: string;
  readonly reason: string;
}

export interface Revert {
  readonly easy: boolean;
  readonly reason: string;
}

export interface Evidence {
  readonly check: Check | NoCheck;
  readonly gone?: Gone;
  readonly wanted?: Wanted;
  readonly contradiction?: Contradiction;
  readonly revert: Revert;
}

export type CitedFiles = ReadonlyMap<string, string | undefined>;

export type EvidenceValidation =
  | { readonly kind: 'accepted'; readonly evidence: Evidence }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };
