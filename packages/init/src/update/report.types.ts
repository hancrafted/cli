export interface Report {
  readonly lines: readonly string[];
  readonly changes: number;
  readonly conflicts: number;
}
