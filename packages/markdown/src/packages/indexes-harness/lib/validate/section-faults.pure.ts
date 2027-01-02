import type { ConfigKey } from '@hancrafted/kernel';

import { invalidValue, noMap, unrecognisedKeys } from '../../../foundation/lib/config/key-faults.pure.ts';
import { isStringList } from '../../../foundation/lib/config/selector-faults.pure.ts';
import { walksInto } from '../../../foundation/lib/tree/corpus-entry.pure.ts';
import { fileNameWayOut, folderWayOut } from '../../../foundation/lib/tree/selector-grammar.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import type { FolderSettings, IndexesConfig } from '../section/section.types.ts';

const SECTION: ConfigKey = ['indexes'];
const SOURCE: ConfigKey = [...SECTION, 'descriptionFile'];
const FOLDERS: ConfigKey = [...SECTION, 'folders'];

const SECTION_KEYS: Record<keyof IndexesConfig, true> = { descriptionFile: true, folders: true };
const FOLDER_KEYS: Record<keyof FolderSettings, true> = { entryFields: true };

const BREAKS_AN_ENTRY = /[\r\n[\]<>]/;

function isFieldList(written: unknown): boolean {
  if (!isStringList(written) || written.length === 0) return false;
  const named = written.every((field) => field.trim() !== '' && !BREAKS_AN_ENTRY.test(field));
  return named && new Set(written).size === written.length;
}

function unindexableWayOut(folder: string): string | undefined {
  const wayOut = folderWayOut(folder);
  if (wayOut !== undefined || folder === './') return wayOut;
  const isWalked = folder.slice(0, -1).split('/').every(walksInto);
  return isWalked ? undefined : `"${folder}" is a folder that the command never reads; take it out`;
}

function sourceFaults(section: Record<string, unknown>): readonly KeyFault[] {
  if (!('descriptionFile' in section)) return [];
  const written = section.descriptionFile;
  const wayOut = typeof written === 'string' ? fileNameWayOut(written) : 'must be a file name, such as index.md';
  return wayOut === undefined ? [] : [invalidValue(SOURCE, wayOut)];
}

function folderFaults([folder, settings]: [string, unknown]): readonly KeyFault[] {
  const at = [...FOLDERS, folder];
  const wayOut = unindexableWayOut(folder);
  if (wayOut !== undefined) return [invalidValue(at, wayOut)];
  if (settings === null) return [];
  if (!isMapping(settings)) return [noMap(at)];
  const fieldList = 'must be a list of different field names, such as [type, status]';
  const isWrong = 'entryFields' in settings && !isFieldList(settings.entryFields);
  return [
    ...unrecognisedKeys(settings, FOLDER_KEYS, at),
    ...(isWrong ? [invalidValue([...at, 'entryFields'], fieldList)] : []),
  ];
}

function foldersFaults(folders: unknown): readonly KeyFault[] {
  if (!isMapping(folders) || Object.keys(folders).length === 0) {
    return [invalidValue(FOLDERS, 'must be a map with at least one folder, such as docs/: {}')];
  }
  return Object.entries(folders).flatMap(folderFaults);
}

export function sectionFaults(section: unknown): readonly KeyFault[] {
  if (!isMapping(section)) return [noMap(SECTION)];
  return [
    ...unrecognisedKeys(section, SECTION_KEYS, SECTION),
    ...sourceFaults(section),
    ...foldersFaults(section.folders),
  ];
}

export function isIndexesConfig(section: unknown): section is IndexesConfig {
  return sectionFaults(section).length === 0;
}
