import type { LeftOut } from '../score/score.types.ts';

export type ListRow =
  | {
      readonly id: string;
      readonly title: string;
      readonly values: Readonly<Record<string, readonly string[]>>;
      readonly reason: string;
      readonly quote: string;
      readonly next: string;
    }
  | { readonly id: string; readonly title: string; readonly problem: string };

export interface Printed {
  readonly file: string;
  readonly rows: readonly ListRow[];
  readonly leftOut: readonly LeftOut[];
}

export interface Listed {
  readonly id: string;
  readonly title: string;
}
