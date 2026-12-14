export interface Observation {
  readonly currents: ReadonlyMap<string, string | undefined>;
  readonly textOf: (path: string) => string | undefined;
}
