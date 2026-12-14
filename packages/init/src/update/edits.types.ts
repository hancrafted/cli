export interface Edits {
  readonly files: ReadonlyMap<string, string | undefined>;
  readonly links: ReadonlyMap<string, string | undefined>;
}
