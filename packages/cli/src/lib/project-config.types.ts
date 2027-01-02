import type { ADR_SECTION, AdrSettings, ConfigText } from '@hancrafted/adr';
import type { ExitCodes } from '@hancrafted/config';
import type { EVALS_SECTION, EvalsConfig } from '@hancrafted/evals';
import type { INIT_SECTION, InitConfig } from '@hancrafted/init';
import type { AbsolutePath, ConfigSection, Fs } from '@hancrafted/kernel';
import type { MARKDOWN_SECTION, MarkdownReading } from '@hancrafted/markdown';
import type { ReadSettings, VERIFY_SECTION } from '@hancrafted/verify';

export type SlotsSection = ConfigSection<'slots', { readonly enabled: boolean }>;

export type Sections = readonly [
  typeof ADR_SECTION,
  typeof EVALS_SECTION,
  typeof INIT_SECTION,
  typeof MARKDOWN_SECTION,
  typeof VERIFY_SECTION,
  SlotsSection,
];

export interface ConfigCall {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly command: string | undefined;
  readonly named: string | undefined;
  readonly creatable?: AbsolutePath | undefined;
}

export interface CalledConfig {
  readonly call: Pick<ConfigCall, 'command' | 'named'>;
  readonly configText: ConfigText;
  readonly readVerifySettings: ReadSettings;
}

export interface CallConfig {
  readonly exitCodes: ExitCodes;
  readonly configText: ConfigText;
  readonly adr: AdrSettings | undefined;
  readonly evals: EvalsConfig | undefined;
  readonly init: Omit<InitConfig, 'path' | 'text' | 'editConfig'> | undefined;
  readonly readVerifySettings: ReadSettings;
  readonly slots: { readonly enabled: boolean } | undefined;
  readonly markdown: MarkdownReading | undefined;
  readonly refusal: readonly string[];
}
