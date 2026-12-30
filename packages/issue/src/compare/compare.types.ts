export interface Change {
  readonly id: string;
  readonly field: string;
  readonly from: readonly string[];
  readonly to: readonly string[];
  readonly fromReason: string;
  readonly toReason: string;
}

export interface RuleChange {
  readonly field: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

export type Basis = 'config' | 'skill' | 'model' | 'effort' | 'agent' | 'set' | 'code' | 'hancrafted';

export interface Comparison {
  readonly differs: Readonly<Record<Basis, boolean>>;
  readonly changed: readonly Change[];
  readonly unchanged: number;
  readonly appeared: readonly string[];
  readonly disappeared: readonly string[];
  readonly failedInFirst: readonly string[];
  readonly failedInSecond: readonly string[];
  readonly failedInBoth: readonly string[];
  readonly rules: readonly RuleChange[] | 'not stored';
}

export type Compared =
  | { readonly kind: 'compared'; readonly comparison: Comparison }
  | { readonly kind: 'refused'; readonly problem: string };
