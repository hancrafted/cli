import { withoutDotSlash } from './path-patterns.pure.ts';
import type { PluginSettings } from './plugin.types.ts';

const WHERE = '.oxlintrc.json: "settings.hancrafted';
const KEYS = ['governedFiles', 'testDataFiles', 'publicApiFiles', 'packageFolders'] as const;
const DEFAULT_PACKAGE_FOLDERS = ['src/packages/*'];
const PATTERN_SYNTAX = /[*?{}[\]]/;

type Json = Readonly<Record<string, unknown>>;

const isJsonObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function patternsIn(raw: Json, key: (typeof KEYS)[number]): readonly string[] | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string')) return value;
  throw new Error(`${WHERE}.${key}" must be a non-empty list of strings`);
}

function packageFolder(pattern: string): string {
  const folder = withoutDotSlash(pattern).replace(/\/+$/, '');
  const odd = folder.split('/').find((name) => name === '' || (name !== '*' && PATTERN_SYNTAX.test(name)));
  if (odd === undefined) return folder;
  throw new Error(
    `${WHERE}.packageFolders" entry "${pattern}" must be a path of folder names where "*" alone stands for any one folder name, and "${odd}" is not one`,
  );
}

export function pluginSettings(raw: unknown): PluginSettings {
  const settings = raw ?? {};
  if (!isJsonObject(settings)) throw new Error(`${WHERE}" must be an object`);
  const unknownKey = Object.keys(settings).find((key) => !KEYS.some((known) => known === key));
  if (unknownKey !== undefined) throw new Error(`${WHERE}.${unknownKey}" is no setting; use ${KEYS.join(', ')}`);
  return {
    governedFiles: patternsIn(settings, 'governedFiles'),
    testDataFiles: patternsIn(settings, 'testDataFiles') ?? [],
    publicApiFiles: patternsIn(settings, 'publicApiFiles') ?? [],
    packageFolders: (patternsIn(settings, 'packageFolders') ?? DEFAULT_PACKAGE_FOLDERS).map(packageFolder),
  };
}
