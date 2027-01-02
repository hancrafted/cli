import type { ADR_SECTION, AdrSettings, ConfigText } from '@hancrafted/adr';
import type { ExitCodes } from '@hancrafted/config';
import type { EVALS_SECTION, EvalsConfig } from '@hancrafted/evals';
import type { AbsolutePath, ConfigSection, Fs } from '@hancrafted/kernel';
import type { MARKDOWN_SECTION, MarkdownReading } from '@hancrafted/markdown';

export type SlotsSection = ConfigSection<'slots', { readonly enabled: boolean }>;

export type Sections = readonly [typeof ADR_SECTION, typeof EVALS_SECTION, typeof MARKDOWN_SECTION, SlotsSection];

export interface ConfigCall {
  readonly fs: Fs;
  readonly cwd: AbsolutePath;
  readonly command: string | undefined;
  readonly named: string | undefined;
}

export interface CalledConfig {
  readonly named: string | undefined;
  readonly configText: ConfigText;
}

export interface CallConfig {
  readonly exitCodes: ExitCodes;
  readonly configText: ConfigText;
  readonly adr: AdrSettings | undefined;
  readonly evals: EvalsConfig | undefined;
  readonly slots: { readonly enabled: boolean } | undefined;
  readonly markdown: MarkdownReading | undefined;
  readonly refusal: readonly string[];
}
