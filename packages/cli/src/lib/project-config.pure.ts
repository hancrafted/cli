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
import { INIT_SECTION } from '@hancrafted/init';
import { MARKDOWN_SECTION, type MarkdownReading } from '@hancrafted/markdown';
import { type SettingsAnswer, VERIFY_SECTION } from '@hancrafted/verify';

import type { CallConfig, CalledConfig, Sections, SlotsSection } from './project-config.types.ts';

export const sectionsWith = (slots: SlotsSection): Sections => [
  ADR_SECTION,
  EVALS_SECTION,
  INIT_SECTION,
  MARKDOWN_SECTION,
  VERIFY_SECTION,
  slots,
];

type Reading = ConfigReading<ResolvedConfig<Sections>>;

const handedFault = ({ file, key, code }: PlacedFault) => ({ code, location: key.length === 0 ? file : shownKey(key) });

const isMissing = (reading: Pick<Extract<Reading, { kind: 'refused' }>, 'faults'>): boolean =>
  reading.faults.some(({ code }) => code === 'CONFIG_NOT_FOUND');

export function markdownReadingOf(
  reading: ConfigReading<Partial<Pick<ResolvedConfig<Sections>, 'markdown'>>>,
  file: string,
): MarkdownReading {
  if (reading.kind === 'resolved') return { file, settings: reading.value.markdown, faults: [], lines: [] };
  return { file, faults: reading.faults.map(handedFault), lines: isMissing(reading) ? [] : reading.lines };
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const listIn = (value: unknown, key: string): readonly unknown[] => {
  const list = isRecord(value) ? value[key] : undefined;
  return Array.isArray(list) ? list : [];
};

function governedFoldersIn({ markdown }: Readonly<Record<string, unknown>>): readonly string[] | undefined {
  if (!isRecord(markdown)) return undefined;
  const folders = listIn(markdown.frontmatter, 'rules').flatMap((rule) => listIn(rule, 'folders'));
  return folders.filter((folder) => typeof folder === 'string');
}

function initConfigOf({ value, written }: Extract<Reading, { kind: 'resolved' }>): CallConfig['init'] {
  const { init, hancraftedVersion, project, adr, verify, evals } = value;
  const setsGitHooks = isRecord(written.verify) && written.verify.gitHooks !== undefined;
  return {
    settings: init,
    pinnedVersion: hancraftedVersion,
    baseBranch: project.baseBranch,
    zones: project.zones,
    packs: adr.packs,
    gitHooks: setsGitHooks ? verify.gitHooks : undefined,
    governedFolders: governedFoldersIn(written),
    suiteFolders: evals.suiteFolders,
  };
}

const sectionsIn = (reading: Reading): Pick<CallConfig, 'exitCodes' | 'adr' | 'evals' | 'init' | 'slots'> =>
  reading.kind === 'resolved'
    ? {
        exitCodes: reading.value.exitCodes,
        adr: reading.value.adr,
        evals: reading.value.evals,
        init: initConfigOf(reading),
        slots: reading.value.slots,
      }
    : { exitCodes: DEFAULT_EXIT_CODES, adr: undefined, evals: undefined, init: undefined, slots: undefined };

export function verifySettingsOf(reading: Reading): SettingsAnswer {
  if (reading.kind === 'refused') return { kind: 'refused', lines: reading.lines };
  const { verify, project } = reading.value;
  const { baseBranch, documentFiles } = project;
  return { kind: 'resolved', value: { verify, baseBranch, documentFiles } };
}

function refusalOf(reading: Reading, { command, named }: CalledConfig['call']): readonly string[] {
  if (reading.kind === 'resolved') return [];
  const answersItself = command === 'markdown' && named !== undefined && isMissing(reading);
  return answersItself ? [] : reading.lines;
}

export function callConfigOf(reading: Reading, { call, configText, readVerifySettings }: CalledConfig): CallConfig {
  const file = reading.kind === 'resolved' ? reading.file : (call.named ?? CONFIG_FILE);
  return {
    ...sectionsIn(reading),
    configText,
    readVerifySettings,
    markdown: file === undefined ? undefined : markdownReadingOf(reading, file),
    refusal: refusalOf(reading, call),
  };
}
