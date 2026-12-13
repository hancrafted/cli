export type DepMap = Record<string, string>;

export interface TsupFacts {
  configSources: readonly string[];
  scripts: unknown;
}

export interface HarnessSigns {
  files: readonly string[];
  hasArchgateFolder: boolean;
  deps: DepMap;
  hasInstalledTypescriptEslint: boolean;
}
