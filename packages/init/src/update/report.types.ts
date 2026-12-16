export interface Report {
  readonly lines: readonly string[];
  readonly changes: number;
  readonly conflicts: number;
}

export interface Counts {
  readonly changes: number;
  readonly effects: number;
  readonly conflicts: number;
}

export type CommandName = 'init' | 'update';
