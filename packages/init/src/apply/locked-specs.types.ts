export interface LockedState {
  readonly locked: ReadonlyMap<string, string>;
  readonly declared: ReadonlySet<string>;
}
