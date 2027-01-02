import { basename } from 'node:path';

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

import { MARKDOWN_SECTION } from './markdown-section.pure.ts';
import type { CallConfig, CalledConfig, HandedConfig, SlotsSection } from './project-config.types.ts';

export const sectionsWith = (slots: SlotsSection) => [ADR_SECTION, EVALS_SECTION, MARKDOWN_SECTION, slots] as const;

type Reading = ConfigReading<ResolvedConfig<ReturnType<typeof sectionsWith>>>;

function hasTheFormOfTheOldMarkdownConfig(named: string | undefined, reading: Reading): boolean {
  if (named === undefined || basename(named) === CONFIG_FILE) return false;
  return reading.kind === 'resolved'
    ? reading.value.markdown === undefined
    : reading.faults.every(({ key }) => key[0] !== MARKDOWN_SECTION.name);
}

const handedFault = ({ file, key, code }: PlacedFault) => ({ code, location: key.length === 0 ? file : shownKey(key) });

function handedMarkdown(reading: Reading, named: string | undefined): HandedConfig | undefined {
  if (reading.kind === 'refused') {
    return { file: named ?? CONFIG_FILE, section: undefined, faults: reading.faults.map(handedFault) };
  }
  const { file, value } = reading;
  const isHanded = file !== undefined && (value.markdown !== undefined || named !== undefined);
  return isHanded ? { file, section: value.markdown ?? {}, faults: [] } : undefined;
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

export function callConfigOf(reading: Reading, { command, named, configText }: CalledConfig): CallConfig {
  const isOldForm = command === 'markdown' && hasTheFormOfTheOldMarkdownConfig(named, reading);
  return {
    ...sectionsIn(reading),
    configText,
    markdown: isOldForm ? undefined : handedMarkdown(reading, named),
    refusal: reading.kind === 'refused' && !isOldForm ? reading.lines : [],
  };
}
