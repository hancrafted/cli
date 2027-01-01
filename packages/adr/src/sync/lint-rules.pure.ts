import type { Pack } from '../catalog/catalog.types.ts';
import { isRecord } from '../catalog/guards.pure.ts';
import { layersOf, loadsPlugin, switchesOn } from './lint-config.pure.ts';
import type { LintLayer, TextOf } from './lint-config.types.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';

const LINT_CONFIG = '.oxlintrc.json';
const LINT_CONFIGS = [LINT_CONFIG, '.oxlintrc.jsonc'];
const PLUGIN_FILE = '.archgate/oxlint-plugin/index.ts';

function settingsFor(missing: readonly string[], layers: readonly LintLayer[]): string {
  const plugin = loadsPlugin(layers, PLUGIN_FILE) ? '' : `"jsPlugins": ["./${PLUGIN_FILE}"] and `;
  return `${plugin}"rules": { ${missing.map((rule) => `"${rule}": "error"`).join(', ')} }`;
}

function uncheckedRules(rules: readonly string[], config: string, textOf: TextOf): string[] {
  const layers = layersOf(config, textOf);
  const missing = rules.filter((rule) => !switchesOn(layers, rule));
  if (missing.length === 0) return [];
  const them = missing.length === 1 ? 'it' : 'them';
  return [
    `note: nothing checks ${missing.join(', ')}: ${config} does not switch ${them} on. Add ${settingsFor(missing, layers)} to ${config}.`,
  ];
}

function ruleNotes(packs: readonly Pack[], textOf: TextOf): string[] {
  const rules = packs.flatMap(({ lintRules }) => lintRules.map((rule) => `hancrafted/${rule}`));
  if (rules.length === 0) return [];
  const config = LINT_CONFIGS.find((path) => textOf(path) !== undefined);
  if (config === undefined) {
    return [
      `note: nothing checks ${rules.join(', ')}: there is no ${LINT_CONFIG}. Install oxlint and create ${LINT_CONFIG} with ${settingsFor(rules, [])}.`,
    ];
  }
  try {
    return uncheckedRules(rules, config, textOf);
  } catch {
    return [
      `note: ${config} is not valid JSON, so nobody knows whether it switches on ${rules.join(', ')}. Repair it and run this command again.`,
    ];
  }
}

const holdsGlobs = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : isRecord(value) && Object.values(value).some(holdsGlobs);

function unreadKeyNotes(textOf: TextOf): string[] {
  const config: unknown = JSON.parse(textOf(PROJECT_CONFIG) ?? '{}');
  const keys = ['jsdocGlobs', 'adrExemptions'].filter((key) => isRecord(config) && holdsGlobs(config[key]));
  if (keys.length === 0) return [];
  return [
    `note: no code rule reads ${keys.join(' and ')} of ${PROJECT_CONFIG} any more. In ${LINT_CONFIG}, settings.hancrafted.publicApiFiles takes the globs of jsdocGlobs, and an override takes an exemption.`,
  ];
}

export const lintNotes = (packs: readonly Pack[], textOf: TextOf): string[] => [
  ...ruleNotes(packs, textOf),
  ...unreadKeyNotes(textOf),
];
