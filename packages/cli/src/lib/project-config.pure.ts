import { basename } from 'node:path';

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
import type { CallConfig, HandedConfig } from './project-config.types.ts';

export const SECTIONS = [EVALS_SECTION, MARKDOWN_SECTION] as const;

type Reading = ConfigReading<ResolvedConfig<typeof SECTIONS>>;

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

export function callConfigOf(reading: Reading, command: string | undefined, named: string | undefined): CallConfig {
  const exitCodes = reading.kind === 'resolved' ? reading.value.exitCodes : DEFAULT_EXIT_CODES;
  if (command === 'markdown' && hasTheFormOfTheOldMarkdownConfig(named, reading)) {
    return { exitCodes, evals: undefined, markdown: undefined, refusal: [] };
  }
  return {
    exitCodes,
    evals: reading.kind === 'resolved' ? reading.value.evals : undefined,
    markdown: handedMarkdown(reading, named),
    refusal: reading.kind === 'refused' ? reading.lines : [],
  };
}
