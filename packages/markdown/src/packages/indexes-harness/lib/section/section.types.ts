import type { FileName, FolderPath } from '../../../response-contract/lib/config-selector.types.ts';

export interface DirectorySettings {
  readonly entryFields?: readonly string[];
}

export interface IndexesConfig {
  readonly descriptionSource?: FileName;
  readonly directories: Readonly<Record<FolderPath, DirectorySettings | null>>;
}
