import type { Pack } from '../catalog/catalog.types.ts';
import { addEntries, block } from './lint-advice.pure.ts';
import { lintConfigIn, PLUGIN_FILE, PLUGIN_NAME } from './lint-config.pure.ts';
import type { LintConfig, TextOf, UsableLintConfig } from './lint-config.types.ts';

const rulesOf = (packs: readonly Pack[]): readonly string[] => packs.flatMap(({ lintRules }) => Object.keys(lintRules));

function missingEntries(
  { pluginName, ignoresHarness }: UsableLintConfig,
  rules: readonly string[],
): Record<string, unknown> {
  return {
    ...(pluginName === undefined ? { jsPlugins: [`./${PLUGIN_FILE}`] } : {}),
    ...(ignoresHarness ? {} : { ignorePatterns: ['.archgate/**'] }),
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

function missingNotes(packs: readonly Pack[], config: UsableLintConfig): string[] {
  const rules = rulesOf(packs)
    .map((rule) => `${config.pluginName ?? PLUGIN_NAME}/${rule}`)
    .filter((rule) => !config.switchesOn(rule));
  return rules.length === 0 ? [] : [missingNote(config, rules.join(', '), missingEntries(config, rules))];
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
  return missingNotes(packs, config);
}
