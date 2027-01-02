import { ADR_SECTION, type ConfigText } from '@hancrafted/adr';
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
import type { AbsolutePath, FsRead } from '@hancrafted/kernel';
import { MARKDOWN_SECTION, type MarkdownReading } from '@hancrafted/markdown';
import { type SettingsAnswer, VERIFY_SECTION } from '@hancrafted/verify';

import { absoluteFrom } from './absolute-path.pure.ts';
import type { CallConfig, CalledConfig, Sections, SlotsSection } from './project-config.types.ts';

export const sectionsWith = (slots: SlotsSection): Sections => [
  ADR_SECTION,
  EVALS_SECTION,
  INIT_SECTION,
  MARKDOWN_SECTION,
  VERIFY_SECTION,
  slots,
];

export const configTextOf = (
  cwd: AbsolutePath,
  file: string = CONFIG_FILE,
  content: FsRead = { kind: 'missing' },
): ConfigText => ({
  file,
  path: absoluteFrom(cwd, file),
  text: content.kind === 'text' ? content.text : undefined,
});

type Reading = ConfigReading<ResolvedConfig<Sections>>;

const isOtherItem =
  (fault: PlacedFault) =>
  (other: PlacedFault): boolean =>
    other.code === fault.code &&
    shownKey(other.key) === shownKey(fault.key) &&
    shownKey(other.foundAt) !== shownKey(fault.foundAt);

const handedFaults = (faults: readonly PlacedFault[]): MarkdownReading['faults'] =>
  faults
    .filter((fault, index) => !faults.slice(0, index).some(isOtherItem(fault)))
    .map(({ file, key, code }) => ({ code, location: key.length === 0 ? file : shownKey(key) }));

const isMissing = (reading: Pick<Extract<Reading, { kind: 'refused' }>, 'faults'>): boolean =>
  reading.faults.some(({ code }) => code === 'CONFIG_NOT_FOUND');

export function markdownReadingOf(
  reading: ConfigReading<Partial<Pick<ResolvedConfig<Sections>, 'markdown'>>>,
  file: string,
): MarkdownReading {
  if (reading.kind === 'resolved') return { file, settings: reading.value.markdown, faults: [], lines: [] };
  return { file, faults: handedFaults(reading.faults), lines: isMissing(reading) ? [] : reading.lines };
}

export function markdownReadingIn(reading: Reading, file: string): MarkdownReading | undefined {
  if (reading.kind === 'resolved') return reading.file === undefined ? undefined : markdownReadingOf(reading, file);
  const faults = handedFaults(reading.faults.map((fault) => ({ ...fault, file })));
  return { file, faults, lines: reading.lines };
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
