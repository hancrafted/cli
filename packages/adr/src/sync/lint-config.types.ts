export type TextOf = (path: string) => string | undefined;

export interface LintLayer {
  readonly jsPlugins: readonly unknown[];
  readonly rules: Readonly<Record<string, unknown>>;
  readonly overrides: readonly Readonly<Record<string, unknown>>[];
}
