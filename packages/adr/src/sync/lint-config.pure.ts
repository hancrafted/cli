import { posix } from 'node:path';

import { isRecord } from '../catalog/guards.pure.ts';
import { parseJsonc, withoutComments } from './jsonc.pure.ts';
import type { LintConfig, LintLayer, UsableLintConfig, TextOf } from './lint-config.types.ts';

export const PLUGIN_NAME = 'hancrafted';
export const PLUGIN_FILE = '.archgate/oxlint-plugin/index.ts';

const NO_CONFIG: UsableLintConfig = {
  kind: 'none',
  file: '.oxlintrc.json',
  pluginName: undefined,
  ignoresHarness: false,
  namesPackageFolders: false,
  switchesOn: () => false,
};

const JSON_FILE = /\.jsonc?$/;
const CONFIG_FILES = ['.oxlintrc.json', '.oxlintrc.jsonc', 'oxlint.config.ts', 'oxlint.config.mts'];
const VITE_CONFIGS = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map((extension) => `vite.config.${extension}`);
const VITE_PLUS = /['"]vite-plus['"/]/;
const HARNESS_FOLDER = /["'`]\/?(?:\*\*\/)?\.archgate(?:\/\*{0,2})?["'`]/;
const SWITCHED_ON = '["\'`]\\s*:\\s*\\[?\\s*(?:["\'`](?:error|deny|warn)["\'`]|[12])';

const OFF: ReadonlySet<unknown> = new Set(['off', 'allow', 0]);

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const recordOf = (value: unknown): Readonly<Record<string, unknown>> => (isRecord(value) ? value : {});
const rulesIn = (value: unknown): LintLayer['rules'] => recordOf(recordOf(value).rules);

function configAt(path: string, textOf: TextOf): Readonly<Record<string, unknown>> | undefined {
  const text = textOf(path);
  if (text === undefined) return undefined;
  const config = parseJsonc(text);
  if (!isRecord(config)) throw new SyntaxError(`${path} is not a JSON object`);
  return config;
}

function layersOf(path: string, textOf: TextOf, seen: readonly string[] = []): readonly LintLayer[] {
  const config = seen.includes(path) ? undefined : configAt(path, textOf);
  if (config === undefined) return [];
  const extended = listOf(config.extends).filter((entry) => typeof entry === 'string');
  const own = {
    jsPlugins: listOf(config.jsPlugins),
    rules: rulesIn(config),
    overrides: listOf(config.overrides).map(rulesIn),
  };
  return [
    own,
    ...extended
      .toReversed()
      .flatMap((entry) => layersOf(posix.join(posix.dirname(path), entry), textOf, [...seen, path])),
  ];
}

const isOn = (setting: unknown): boolean =>
  setting !== undefined && !OFF.has(Array.isArray(setting) ? setting[0] : setting);

const switchesOn = (layers: readonly LintLayer[], rule: string): boolean =>
  isOn(layers.find(({ rules }) => Object.hasOwn(rules, rule))?.rules[rule]) ||
  layers.some(({ overrides }) => overrides.some((rules) => isOn(rules[rule])));

function pluginNameIn(layers: readonly LintLayer[]): string | undefined {
  const entry = layers
    .flatMap(({ jsPlugins }) => jsPlugins)
    .find((plugin) => JSON.stringify(plugin).includes(PLUGIN_FILE));
  if (entry === undefined) return undefined;
  const { name } = recordOf(entry);
  return typeof name === 'string' ? name : PLUGIN_NAME;
}

function jsonConfig(file: string, textOf: TextOf): LintConfig {
  try {
    const own = recordOf(configAt(file, textOf));
    const layers = layersOf(file, textOf);
    return {
      kind: 'json',
      file,
      pluginName: pluginNameIn(layers),
      ignoresHarness: HARNESS_FOLDER.test(JSON.stringify(listOf(own.ignorePatterns))),
      namesPackageFolders: recordOf(recordOf(own.settings)[PLUGIN_NAME]).packageFolders !== undefined,
      switchesOn: (rule) => switchesOn(layers, rule),
    };
  } catch {
    return { kind: 'broken', file };
  }
}

function scriptConfig(file: string, text: string): UsableLintConfig {
  const code = withoutComments(text);
  return {
    kind: 'script',
    file,
    pluginName: code.includes(PLUGIN_FILE) ? PLUGIN_NAME : undefined,
    ignoresHarness: HARNESS_FOLDER.test(code),
    namesPackageFolders: code.includes('packageFolders'),
    switchesOn: (rule) => new RegExp(`["'\`]${rule}${SWITCHED_ON}`).test(code),
  };
}

function configFilesIn(textOf: TextOf): readonly string[] {
  const files = CONFIG_FILES.filter((file) => textOf(file) !== undefined);
  return files.length > 0 ? files : VITE_CONFIGS.filter((file) => VITE_PLUS.test(textOf(file) ?? '')).slice(0, 1);
}

export function lintConfigIn(textOf: TextOf): LintConfig {
  const files = configFilesIn(textOf);
  if (files.length === 0) return NO_CONFIG;
  if (files.length > 1) return { kind: 'several', files };
  const [file] = files;
  return JSON_FILE.test(file) ? jsonConfig(file, textOf) : scriptConfig(file, textOf(file) ?? '');
}
