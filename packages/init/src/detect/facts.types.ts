export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

export type PackSource = 'binary' | 'repository';

export type Host = 'github' | 'gitlab' | 'bitbucket' | 'other' | 'none';

export interface Finding {
  what: string;
  where: string;
}

export interface ZoneSpec {
  readonly files: readonly string[];
  readonly mayImport: readonly string[];
  readonly mayUseNode: boolean;
}

export type Zones = Readonly<Record<string, ZoneSpec>>;

export type HooksTarget =
  | { readonly kind: 'husky' | 'husky8' | 'other' }
  | { readonly kind: 'rootHusky'; readonly hooks: string; readonly folder: string };

export interface HuskyFolders {
  readonly ownHooks: string;
  readonly husky8Hooks: string;
  readonly rootHooks: string;
  readonly rootHusky8Hooks: string;
  readonly folder: string;
}

export interface HooksPath {
  readonly scope: 'local' | 'inherited';
  readonly value: string;
  readonly target: HooksTarget;
}

export interface HuskyRun {
  readonly prepare: string;
  readonly target: string;
  readonly install: boolean;
}

export type RootHuskyDeclaration =
  | { readonly huskyFolder: true; readonly run?: HuskyRun }
  | { readonly huskyFolder: false; readonly run: HuskyRun };

export interface GitSetting {
  readonly key: string;
  readonly value: string;
}

export interface BaseBranchSources {
  readonly declared: string | undefined;
  readonly declaredAcceptedByGit: boolean;
  readonly originHead: string | undefined;
  readonly initDefaultBranch: string | undefined;
}

export type MalformedBaseBranch = 'not-a-branch-name' | 'ref-shaped';

export type BaseBranch =
  | { readonly kind: 'branch'; readonly branch: string }
  | { readonly kind: 'malformed'; readonly reason: MalformedBaseBranch; readonly value: string };

export interface Facts {
  defaultBranch: string;
  packageManager: PackageManager;
  host: Host;
  remoteHost?: string;
  apiDependentTools: string[];
  typescriptMajor?: number;
  zones?: Zones;
  commentString: string;
  localCommentSettings: readonly GitSetting[];
  gitFolder: string;
  hooksPath?: HooksPath;
  rootHusky?: RootHuskyDeclaration;
  packSource: PackSource;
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
