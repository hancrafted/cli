import type { Pack } from '../catalog/catalog.types.ts';
import { isRecord } from '../catalog/guards.pure.ts';
import { addEntries, block } from './lint-advice.pure.ts';
import { lintConfigIn, PLUGIN_FILE, PLUGIN_NAME } from './lint-config.pure.ts';
import type { LintConfig, TextOf, UsableLintConfig } from './lint-config.types.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';
import { unreadKeyNotes } from './unread-keys.pure.ts';

const DEFAULT_PACKAGE_FOLDERS = 'src/packages/*';
const MODULE_ADR = /^HMOD-/;

type Harness = Readonly<Record<string, unknown>>;

const rulesOf = (packs: readonly Pack[]): readonly (readonly [string, string])[] =>
  packs.flatMap(({ lintRules }) => Object.entries(lintRules));

function packageFoldersIn({ packageGlob }: Harness): readonly unknown[] {
  const folders = Array.isArray(packageGlob) ? packageGlob : [packageGlob ?? DEFAULT_PACKAGE_FOLDERS];
  return folders.every((folder) => folder === DEFAULT_PACKAGE_FOLDERS) ? [] : folders;
}

function missingEntries(
  { pluginName, ignoresHarness }: UsableLintConfig,
  rules: readonly string[],
  packageFolders: readonly unknown[],
): Record<string, unknown> {
  return {
    ...(pluginName === undefined ? { jsPlugins: [`./${PLUGIN_FILE}`] } : {}),
    ...(ignoresHarness ? {} : { ignorePatterns: ['.archgate/**'] }),
    ...(packageFolders.length > 0 ? { settings: { [PLUGIN_NAME]: { packageFolders } } } : {}),
    rules: Object.fromEntries(rules.map((rule) => [rule, 'error'])),
  };
}

function missingNote(config: UsableLintConfig, names: string, entries: Record<string, unknown>): string {
  const { kind, file } = config;
  if (kind === 'none') {
    return `note: nothing checks ${names}: there is no config of oxlint. Install oxlint and create ${file} with this text:\n${block(entries)}`;
  }
  if (kind === 'json') {
    return `note: nothing checks ${names}: ${file} does not switch them on. To switch them on, ${addEntries(config, entries)}`;
  }
  return `note: hancrafted does not run ${file}, and the text of this file does not switch on ${names}. If no other file does, ${addEntries(config, entries)}`;
}

function missingNotes(packs: readonly Pack[], config: UsableLintConfig, harness: Harness): string[] {
  const prefix = config.pluginName ?? PLUGIN_NAME;
  const missing = rulesOf(packs)
    .map(([rule, adr]) => ({ rule: `${prefix}/${rule}`, adr }))
    .filter(({ rule }) => !config.switchesOn(rule));
  if (missing.length === 0) return [];
  const isAboutPackages = !config.namesPackageFolders && missing.some(({ adr }) => MODULE_ADR.test(adr));
  const rules = missing.map(({ rule }) => rule);
  const entries = missingEntries(config, rules, isAboutPackages ? packageFoldersIn(harness) : []);
  return [missingNote(config, rules.join(', '), entries)];
}

function unusableNote(config: Exclude<LintConfig, UsableLintConfig>): string {
  return config.kind === 'broken'
    ? `note: ${config.file} is not valid JSON, so nobody knows which code rules it switches on. Repair it and run this command again.`
    : `note: oxlint accepts only one config in a folder, so it stops and checks nothing: there are ${config.files.join(' and ')}. Move everything into one of them, delete the rest and run this command again.`;
}

export function lintNotes(packs: readonly Pack[], textOf: TextOf): string[] {
  if (rulesOf(packs).length === 0) return [];
  const config = lintConfigIn(textOf);
  if (config.kind === 'broken' || config.kind === 'several') return [unusableNote(config)];
  const harness: unknown = JSON.parse(textOf(PROJECT_CONFIG) ?? '{}');
  const keys = isRecord(harness) ? harness : {};
  return [...missingNotes(packs, config, keys), ...unreadKeyNotes(packs, config, keys)];
}
