import type { AdrSettings, ConfigText } from '@hancrafted/adr';
import type { ExitCodes } from '@hancrafted/config';
import type { EvalsConfig } from '@hancrafted/evals';
import type { AbsolutePath, ConfigSection, Fs } from '@hancrafted/kernel';
import type { createMarkdownCommand } from '@hancrafted/markdown';
import type { ReadSettings } from '@hancrafted/verify';

export type HandedConfig = NonNullable<Parameters<typeof createMarkdownCommand>[0]>;

export type SlotsSection = ConfigSection<'slots', { readonly enabled: boolean }>;

export interface ConfigCall {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly command: string | undefined;
  readonly named: string | undefined;
}

export interface CalledConfig {
  readonly command: string | undefined;
  readonly named: string | undefined;
  readonly configText: ConfigText;
  readonly readVerifySettings: ReadSettings;
}

export interface CallConfig {
  readonly exitCodes: ExitCodes;
  readonly configText: ConfigText;
  readonly adr: AdrSettings | undefined;
  readonly evals: EvalsConfig | undefined;
  readonly readVerifySettings: ReadSettings;
  readonly slots: { readonly enabled: boolean } | undefined;
  readonly markdown: HandedConfig | undefined;
  readonly refusal: readonly string[];
}
