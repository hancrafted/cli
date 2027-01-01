import { posix } from 'node:path';

import { isRecord } from '../catalog/guards.pure.ts';
import { parseJsonc } from './jsonc.pure.ts';
import type { LintLayer, TextOf } from './lint-config.types.ts';

const OFF: ReadonlySet<unknown> = new Set(['off', 'allow', 0]);

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const rulesIn = (value: unknown): LintLayer['rules'] => (isRecord(value) && isRecord(value.rules) ? value.rules : {});

export function layersOf(path: string, textOf: TextOf, seen: readonly string[] = []): readonly LintLayer[] {
  const text = seen.includes(path) ? undefined : textOf(path);
  if (text === undefined) return [];
  const config = parseJsonc(text);
  if (!isRecord(config)) throw new SyntaxError(`${path} is not a JSON object`);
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

export const switchesOn = (layers: readonly LintLayer[], rule: string): boolean =>
  isOn(layers.find(({ rules }) => Object.hasOwn(rules, rule))?.rules[rule]) ||
  layers.some(({ overrides }) => overrides.some((rules) => isOn(rules[rule])));

export const loadsPlugin = (layers: readonly LintLayer[], file: string): boolean =>
  layers.some(({ jsPlugins }) => JSON.stringify(jsPlugins).includes(file));
