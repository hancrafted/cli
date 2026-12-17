export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

export type Host = 'github' | 'gitlab' | 'bitbucket' | 'other' | 'none';

export interface Finding {
  what: string;
  where: string;
}

export interface ZoneSpec {
  globs?: string[];
  allow?: string[];
  allowTypeOnly?: string[];
  gate?: boolean;
}

export type ZoneGlobs = Record<string, ZoneSpec>;

export interface HooksPath {
  readonly scope: 'local' | 'inherited';
  readonly value: string;
  readonly realPath: string;
  readonly realProjectRoot: string;
}

export interface GitSetting {
  readonly key: string;
  readonly value: string;
}

export interface Facts {
  defaultBranch: string;
  packageManager: PackageManager;
  host: Host;
  remoteHost?: string;
  apiDependentTools: string[];
  typescriptMajor?: number;
  zoneGlobs?: ZoneGlobs;
  commentString: string;
  localCommentSettings: readonly GitSetting[];
  hooksPath?: HooksPath;
  existing: Finding[];
}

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
