export type TextOf = (path: string) => string | undefined;

export interface LintLayer {
  readonly jsPlugins: readonly unknown[];
  readonly rules: Readonly<Record<string, unknown>>;
  readonly overrides: readonly Readonly<Record<string, unknown>>[];
}

export interface UsableLintConfig {
  readonly kind: 'none' | 'json' | 'script';
  readonly file: string;
  readonly pluginName: string | undefined;
  readonly ignoresHarness: boolean;
  readonly namesPackageFolders: boolean;
  readonly switchesOn: (rule: string) => boolean;
}

export type LintConfig =
  | UsableLintConfig
  | { readonly kind: 'broken'; readonly file: string }
  | { readonly kind: 'several'; readonly files: readonly string[] };
