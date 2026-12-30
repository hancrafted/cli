export interface SetLabels {
  readonly at: number;
  readonly labels: readonly string[];
  readonly certain: boolean;
}

export interface LabelsBefore {
  readonly set: readonly string[];
  readonly perhapsSet: readonly string[];
}
