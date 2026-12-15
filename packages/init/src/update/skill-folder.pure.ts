import type { Collation, FolderState, Sha256, SkillFile } from './skill-folder.types.ts';

const SKILLS_FOLDER = '.agents/skills';

export const EXCLUDED_FILES: ReadonlySet<string> = new Set(['metadata.json']);

export const EXCLUDED_FOLDERS: ReadonlySet<string> = new Set(['.git', '__pycache__', '__pypackages__']);

export const folderName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 255) || 'unnamed-skill';

export const folderPath = (name: string): string => `${SKILLS_FOLDER}/${folderName(name)}`;

const AGENT_FOLDER = '.claude/skills';

export const agentPath = (name: string): string => `${AGENT_FOLDER}/${folderName(name)}`;

const ENCODER = new TextEncoder();

const CR = 13;

const LF = 10;

function compareBytes(left: Uint8Array, right: Uint8Array): number {
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return left.length - right.length;
}

const hasCrlf = (bytes: Uint8Array): boolean => bytes.some((byte, index) => byte === CR && bytes[index + 1] === LF);

function folded(bytes: Uint8Array): Uint8Array {
  if (bytes.includes(0) || !hasCrlf(bytes)) return bytes;
  return bytes.filter((byte, index) => byte !== CR || bytes[index + 1] !== LF);
}

function joined(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  chunks.reduce((offset, chunk) => {
    out.set(chunk, offset);
    return offset + chunk.length;
  }, 0);
  return out;
}

const NUL = new Uint8Array([0]);

export function skillFolderHash(files: readonly SkillFile[], sha256: Sha256): string {
  const encoded = files.map(([path, bytes]) => [ENCODER.encode(path.split('\\').join('/')), folded(bytes)] as const);
  const sorted = encoded.toSorted(([left], [right]) => compareBytes(left, right));
  return sha256(joined(sorted.flatMap(([path, body]) => [path, NUL, ENCODER.encode(String(body.length)), NUL, body])));
}

const LOCALE_VARIABLES = ['LC_ALL', 'LC_MESSAGES', 'LANG'];

const LOCALE_TAG = /^([a-z]{2,3})(?:[_-]([a-z]{4}))?(?:[_-]([a-z]{2}|\d{3}))?(?![a-z\d])/i;

const UNICODE_EXTENSION = /^-u(?:-[a-z\d]{3,8})*(?:-[a-z\d][a-z](?:-[a-z\d]{3,8})*)+$/i;

const CASE_FIRST_KEYWORD = /-kf-(upper|lower|false)(?![a-z\d])/;

const COLLATION_KEYWORD = /-co(?![a-z\d])/;

const UPPER_FIRST_LANGUAGES: ReadonlySet<string> = new Set(['da', 'mt']);

type Subtags = readonly [language: string, script: string | undefined, region: string | undefined];

function cantoneseAsChinese([, script, region]: Subtags, extension: string): string {
  const simplified = script === undefined ? region?.toUpperCase() === 'CN' : script.toLowerCase() === 'hans';
  const keyword = simplified ? '-co-pinyin' : '-co-stroke';
  const withKeyword = COLLATION_KEYWORD.test(extension) ? extension : `${extension || '-u'}${keyword}`;
  return `zh-${simplified ? 'Hans' : 'Hant'}${withKeyword}`;
}

interface PosixLocale {
  readonly subtags: Subtags;
  readonly extension: string;
}

function posixLocaleOf(posix: string): PosixLocale {
  const stripped = posix.replace(/[.@].*$/s, '');
  const match = LOCALE_TAG.exec(stripped);
  if (match === null) return { subtags: ['und', undefined, undefined], extension: '' };
  const rest = stripped.slice(match[0].length);
  return { subtags: [match[1], match[2], match[3]], extension: UNICODE_EXTENSION.test(rest) ? rest.toLowerCase() : '' };
}

function caseFirstOf(language: string, extension: string): Collation['caseFirst'] {
  const keyword = CASE_FIRST_KEYWORD.exec(extension)?.[1] as Collation['caseFirst'] | undefined;
  return keyword ?? (UPPER_FIRST_LANGUAGES.has(language) ? 'upper' : 'false');
}

export function collationOf(variables: Readonly<Record<string, string | undefined>>): Collation {
  const posix = LOCALE_VARIABLES.map((name) => variables[name]).find((value) => value !== undefined) ?? '';
  const { subtags, extension } = posixLocaleOf(posix);
  const language = subtags[0].toLowerCase();
  const tag = subtags.filter((subtag) => subtag !== undefined).join('-');
  const locale = language === 'yue' ? cantoneseAsChinese(subtags, extension) : `${tag}${extension}`;
  return { locale, caseFirst: caseFirstOf(language, extension) };
}

export function legacyFolderHash(files: readonly SkillFile[], sha256: Sha256, collation: Collation): string {
  const named = files.map(([path, bytes]) => [path.split('\\').join('/'), bytes] as const);
  const order = { caseFirst: collation.caseFirst };
  const sorted = named.toSorted(([left], [right]) => left.localeCompare(right, collation.locale, order));
  return sha256(joined(sorted.flatMap(([path, bytes]) => [ENCODER.encode(path), bytes])));
}

export function folderState(
  files: readonly SkillFile[] | undefined,
  computedHash: string | undefined,
  sha256: Sha256,
): FolderState {
  if (files === undefined) return 'missing';
  if (computedHash === undefined || computedHash === '') return 'modified';
  return skillFolderHash(files, sha256) === computedHash ? 'tracked' : 'modified';
}
