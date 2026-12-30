export interface Choice {
  readonly value: string;
  readonly reason: string;
  readonly quote: string;
}

export interface Proposal {
  readonly fields: Readonly<Record<string, readonly Choice[]>>;
}

export type Validation =
  | { readonly kind: 'accepted'; readonly proposal: Proposal }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };
