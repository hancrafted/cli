import { namesFiles, withoutDotSlash } from './path-patterns.pure.ts';
import type { PluginSettings } from './plugin.types.ts';

const WHERE = '.oxlintrc.json: "settings.hancrafted';
const KEYS = ['governedFiles', 'testDataFiles', 'publicApiFiles', 'packageFolders'] as const;
const DEFAULT_PACKAGE_FOLDERS = ['src/packages/*'];
const PATTERN_SYNTAX = /^!|[*?{}[\]]/;

type Json = Readonly<Record<string, unknown>>;

const isJsonObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function patternsIn(raw: Json, key: (typeof KEYS)[number]): readonly string[] | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string')) return value;
  throw new Error(`${WHERE}.${key}" must be a non-empty list of strings`);
}

function filePatternsIn(
  raw: Json,
  key: 'governedFiles' | 'testDataFiles' | 'publicApiFiles',
): readonly string[] | undefined {
  const patterns = patternsIn(raw, key);
  const odd = patterns?.find((pattern) => !namesFiles(pattern));
  if (odd === undefined) return patterns;
  throw new Error(
    `${WHERE}.${key}" entry "${odd}" must name files from the root of the repository, such as "src/**/*.ts": "*" stands for any text in one name, "**" for any folders and "{a,b}" for one of several texts, and no other sign is known`,
  );
}

function packageFolder(pattern: string): string {
  const folder = withoutDotSlash(pattern).replace(/\/+$/, '');
  const odd = folder.split('/').find((name) => name === '' || (name !== '*' && PATTERN_SYNTAX.test(name)));
  if (odd === undefined) return folder;
  throw new Error(
    `${WHERE}.packageFolders" entry "${pattern}" must be a path of folder names where "*" alone stands for any one folder name, and "${odd}" is not one`,
  );
}

// decision: HMOD-001 §1.1
function packageFoldersIn(raw: Json): readonly string[] {
  return typeof raw.packageFolders === 'string'
    ? [raw.packageFolders]
    : (patternsIn(raw, 'packageFolders') ?? DEFAULT_PACKAGE_FOLDERS);
}

export function pluginSettings(raw: unknown): PluginSettings {
  const settings = raw ?? {};
  if (!isJsonObject(settings)) throw new Error(`${WHERE}" must be an object`);
  const unknownKey = Object.keys(settings).find((key) => !KEYS.some((known) => known === key));
  if (unknownKey !== undefined) throw new Error(`${WHERE}.${unknownKey}" is no setting; use ${KEYS.join(', ')}`);
  return {
    governedFiles: filePatternsIn(settings, 'governedFiles'),
    testDataFiles: filePatternsIn(settings, 'testDataFiles') ?? [],
    publicApiFiles: filePatternsIn(settings, 'publicApiFiles') ?? [],
    packageFolders: packageFoldersIn(settings).map(packageFolder),
  };
}
