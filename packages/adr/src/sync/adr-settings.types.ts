import type { AbsolutePath, EditConfig } from '@hancrafted/kernel';

export interface AdrSettings {
  readonly packs: readonly string[] | undefined;
}

export interface ConfigText {
  readonly file: string;
  readonly path: AbsolutePath;
  readonly text: string | undefined;
}

export interface AdrCommandSettings extends AdrSettings {
  readonly config: ConfigText;
  readonly editConfig: EditConfig;
}
