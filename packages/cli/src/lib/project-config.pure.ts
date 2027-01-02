import { ADR_SECTION } from '@hancrafted/adr';
import {
  CONFIG_FILE,
  type ConfigReading,
  DEFAULT_EXIT_CODES,
  type PlacedFault,
  type ResolvedConfig,
  shownKey,
} from '@hancrafted/config';
import { EVALS_SECTION } from '@hancrafted/evals';
import { MARKDOWN_SECTION, type MarkdownReading } from '@hancrafted/markdown';
import { type SettingsAnswer, VERIFY_SECTION } from '@hancrafted/verify';

import type { CallConfig, CalledConfig, Sections, SlotsSection } from './project-config.types.ts';

export const sectionsWith = (slots: SlotsSection): Sections => [
  ADR_SECTION,
  EVALS_SECTION,
  MARKDOWN_SECTION,
  VERIFY_SECTION,
  slots,
];

type Reading = ConfigReading<ResolvedConfig<Sections>>;

const handedFault = ({ file, key, code }: PlacedFault) => ({ code, location: key.length === 0 ? file : shownKey(key) });

export function markdownReadingOf(
  reading: ConfigReading<Partial<Pick<ResolvedConfig<Sections>, 'markdown'>>>,
  file: string,
): MarkdownReading {
  if (reading.kind === 'resolved') return { file, settings: reading.value.markdown, faults: [], lines: [] };
  const isMissing = reading.faults.some(({ code }) => code === 'CONFIG_NOT_FOUND');
  return { file, faults: reading.faults.map(handedFault), lines: isMissing ? [] : reading.lines };
}

const sectionsIn = (reading: Reading): Pick<CallConfig, 'exitCodes' | 'adr' | 'evals' | 'slots'> =>
  reading.kind === 'resolved'
    ? {
        exitCodes: reading.value.exitCodes,
        adr: reading.value.adr,
        evals: reading.value.evals,
        slots: reading.value.slots,
      }
    : { exitCodes: DEFAULT_EXIT_CODES, adr: undefined, evals: undefined, slots: undefined };

export function verifySettingsOf(reading: Reading): SettingsAnswer {
  if (reading.kind === 'refused') return { kind: 'refused', lines: reading.lines };
  const { verify, project } = reading.value;
  const { baseBranch, documentFiles } = project;
  return { kind: 'resolved', value: { verify, baseBranch, documentFiles } };
}

export function callConfigOf(reading: Reading, { named, configText, readVerifySettings }: CalledConfig): CallConfig {
  const file = reading.kind === 'resolved' ? reading.file : (named ?? CONFIG_FILE);
  return {
    ...sectionsIn(reading),
    configText,
    readVerifySettings,
    markdown: file === undefined ? undefined : markdownReadingOf(reading, file),
    refusal: reading.kind === 'refused' ? reading.lines : [],
  };
}
