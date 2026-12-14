import { isRecord, parseJson } from '../lib/json.pure.ts';

const ROOT_PACKAGE = '';
const COMPARED_FIELDS = ['version', 'resolved', 'link'] as const;

function packagesOf(text: string | undefined): Record<string, unknown> | undefined {
  const parsed = text === undefined ? undefined : parseJson(text);
  return isRecord(parsed) && isRecord(parsed.packages) ? parsed.packages : undefined;
}

const mayBeAbsent = (entry: unknown): boolean =>
  isRecord(entry) && (entry.optional === true || entry.devOptional === true);

const sameEntry = (locked: unknown, installed: unknown): boolean =>
  isRecord(locked) && isRecord(installed) && COMPARED_FIELDS.every((field) => locked[field] === installed[field]);

export function installIsStale(lockText: string | undefined, installedText: string | undefined): boolean {
  const locked = packagesOf(lockText);
  if (locked === undefined) return false;
  const installed = packagesOf(installedText);
  if (installed === undefined) return true;
  if (Object.keys(installed).some((name) => !Object.hasOwn(locked, name))) return true;
  return Object.entries(locked).some(([name, entry]) => {
    if (name === ROOT_PACKAGE) return false;
    return Object.hasOwn(installed, name) ? !sameEntry(entry, installed[name]) : !mayBeAbsent(entry);
  });
}
