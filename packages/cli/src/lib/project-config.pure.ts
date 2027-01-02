import {
  CONFIG_FILE,
  type ConfigReading,
  DEFAULT_EXIT_CODES,
  type PlacedFault,
  type ResolvedConfig,
  shownKey,
} from '@hancrafted/config';
import { MARKDOWN_SECTION, type MarkdownReading } from '@hancrafted/markdown';

import type { CallConfig } from './project-config.types.ts';

export const SECTIONS = [MARKDOWN_SECTION] as const;

type Reading = ConfigReading<ResolvedConfig<typeof SECTIONS>>;

const handedFault = ({ file, key, code }: PlacedFault) => ({ code, location: key.length === 0 ? file : shownKey(key) });

export function markdownReadingOf(
  reading: ConfigReading<Partial<ResolvedConfig<typeof SECTIONS>>>,
  file: string,
): MarkdownReading {
  if (reading.kind === 'resolved') return { file, settings: reading.value.markdown, faults: [], lines: [] };
  const isMissing = reading.faults.some(({ code }) => code === 'CONFIG_NOT_FOUND');
  return { file, faults: reading.faults.map(handedFault), lines: isMissing ? [] : reading.lines };
}

export function callConfigOf(reading: Reading, named: string | undefined): CallConfig {
  const file = reading.kind === 'resolved' ? reading.file : (named ?? CONFIG_FILE);
  return {
    exitCodes: reading.kind === 'resolved' ? reading.value.exitCodes : DEFAULT_EXIT_CODES,
    markdown: file === undefined ? undefined : markdownReadingOf(reading, file),
    refusal: reading.kind === 'refused' ? reading.lines : [],
  };
}
