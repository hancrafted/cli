export interface CliChoice {
  readonly agent: string;
  readonly model?: string;
  readonly effort?: string;
}

export interface Variant {
  readonly agent: CliChoice;
  readonly judge?: CliChoice;
}
