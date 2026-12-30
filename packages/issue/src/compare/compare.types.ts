export type ComparedBasis =
  | 'config'
  | 'reading'
  | 'skill'
  | 'message'
  | 'model'
  | 'effort'
  | 'agent'
  | 'standIn'
  | 'set'
  | 'code'
  | 'hancrafted';

export type Sameness = 'same' | 'differs' | 'unknown';

export interface ChangedAnswer {
  readonly id: string;
  readonly field: string;
  readonly from: readonly string[];
  readonly to: readonly string[];
  readonly fromReason: string;
  readonly toReason: string;
  readonly text: Sameness;
}

export type Seen =
  | { readonly values: Readonly<Record<string, readonly string[]>> }
  | { readonly problem: string }
  | { readonly absent: string };

export interface Shift {
  readonly id: string;
  readonly before: Seen;
  readonly after: Seen;
}

export interface MovedRule {
  readonly rule: string;
  readonly from: number;
  readonly to: number;
}

export interface RuleChange {
  readonly field: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly moved: readonly MovedRule[];
}

export interface Coverage {
  readonly notSelected: readonly string[] | 'not stored';
  readonly withoutAnswer: readonly string[];
  readonly standIn: boolean;
}

export interface TicketComparison {
  readonly otherText: readonly string[];
  readonly changed: readonly ChangedAnswer[];
  readonly unchanged: number;
  readonly appeared: readonly Shift[];
  readonly disappeared: readonly Shift[];
  readonly leftOut: readonly Shift[];
  readonly inNeither: readonly string[];
  readonly failedInFirst: readonly Shift[];
  readonly failedInSecond: readonly Shift[];
  readonly failedInBoth: readonly Shift[];
}

export interface Comparison extends TicketComparison {
  readonly basis: Readonly<Record<ComparedBasis, Sameness>>;
  readonly coverage: { readonly first: Coverage; readonly second: Coverage };
  readonly variation: number;
  readonly rules: readonly RuleChange[] | 'not stored';
}

export type Compared =
  | { readonly kind: 'compared'; readonly comparison: Comparison }
  | { readonly kind: 'refused'; readonly problem: string };
