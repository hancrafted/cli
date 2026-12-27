import { invalidValue, isStringList, unrecognisedKeys } from '../../../foundation/lib/config/selector-faults.pure.ts';
import { walksInto } from '../../../foundation/lib/tree/corpus-entry.pure.ts';
import { isFileNameToken, isFolderToken } from '../../../foundation/lib/tree/selector-grammar.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { ConfigFault } from '../../../response-contract/index.ts';
import type { DirectorySettings, IndexesConfig } from '../section/section.types.ts';

const SECTION = 'indexes';
const SOURCE = `${SECTION}.descriptionSource`;
const DIRECTORIES = `${SECTION}.directories`;

const SECTION_KEYS: Record<keyof IndexesConfig, true> = { descriptionSource: true, directories: true };
const DIRECTORY_KEYS: Record<keyof DirectorySettings, true> = { entryFields: true };

const BREAKS_AN_ENTRY = /[\r\n[\]<>]/;

function isFieldList(written: unknown): boolean {
  if (!isStringList(written) || written.length === 0) return false;
  const named = written.every((field) => field.trim() !== '' && !BREAKS_AN_ENTRY.test(field));
  return named && new Set(written).size === written.length;
}

function isIndexableFolder(folder: string): boolean {
  if (!isFolderToken(folder)) return false;
  return folder === './' || folder.slice(0, -1).split('/').every(walksInto);
}

function sourceFaults(section: Record<string, unknown>): readonly ConfigFault[] {
  if (!('descriptionSource' in section)) return [];
  const written = section.descriptionSource;
  return typeof written === 'string' && isFileNameToken(written) ? [] : [invalidValue(SOURCE)];
}

function directoryFaults([folder, settings]: [string, unknown]): readonly ConfigFault[] {
  const at = `${DIRECTORIES}.${folder}`;
  if (!isIndexableFolder(folder)) return [invalidValue(at)];
  if (settings === null) return [];
  if (!isMapping(settings)) return [invalidValue(at)];
  const fields = 'entryFields' in settings && !isFieldList(settings.entryFields);
  return [...unrecognisedKeys(settings, DIRECTORY_KEYS, at), ...(fields ? [invalidValue(`${at}.entryFields`)] : [])];
}

function directoriesFaults(directories: unknown): readonly ConfigFault[] {
  if (!isMapping(directories) || Object.keys(directories).length === 0) return [invalidValue(DIRECTORIES)];
  return Object.entries(directories).flatMap(directoryFaults);
}

export function sectionFaults(section: unknown): readonly ConfigFault[] {
  if (!isMapping(section)) return [invalidValue(SECTION)];
  return [
    ...unrecognisedKeys(section, SECTION_KEYS, SECTION),
    ...sourceFaults(section),
    ...directoriesFaults(section.directories),
  ];
}

export function isIndexesConfig(section: unknown): section is IndexesConfig {
  return sectionFaults(section).length === 0;
}
