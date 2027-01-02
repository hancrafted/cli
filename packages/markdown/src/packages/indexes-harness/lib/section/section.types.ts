import type { FileName, FolderPath } from '../../../response-contract/lib/config-selector.types.ts';

export interface FolderSettings {
  readonly entryFields?: readonly string[];
}

export interface IndexesConfig {
  readonly descriptionFile?: FileName;
  readonly folders: Readonly<Record<FolderPath, FolderSettings | null>>;
}
