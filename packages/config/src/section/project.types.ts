export interface Zone {
  readonly files: readonly string[];
  readonly mayImport: readonly string[];
  readonly mayUseNode: boolean;
  readonly pure: boolean;
}

export interface ProjectSettings {
  readonly baseBranch: string | undefined;
  readonly documentFiles: readonly string[];
  readonly documentFolders: readonly string[];
  readonly zones: Readonly<Record<string, Zone>>;
}
