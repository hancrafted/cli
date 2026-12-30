export type Row =
  | {
      readonly id: string;
      readonly title: string;
      readonly values: Readonly<Record<string, readonly string[]>>;
      readonly reason: string;
      readonly quote: string;
      readonly next: string;
    }
  | { readonly id: string; readonly title: string; readonly problem: string };

export interface Listed {
  readonly id: string;
  readonly title: string;
}
