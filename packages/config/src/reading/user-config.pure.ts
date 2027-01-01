import type { ConfigValues } from '../document/config-document.types.ts';
import { isRecord } from '../document/record.pure.ts';
import type { ConfigKey, ConfigSection } from '../section/section.types.ts';
import { checkSections, defaultValues } from './check-sections.pure.ts';
import { layerOf } from './config-file.pure.ts';
import { foundAtOf, reportOf } from './fault-report.pure.ts';
import type { UserConfigFile, UserConfigReading } from './reading.types.ts';

function without(value: unknown, [part, ...below]: ConfigKey): ConfigValues | undefined {
  if (!isRecord(value) || typeof part !== 'string' || !Object.hasOwn(value, part)) return undefined;
  const left = without(value[part], below);
  const entries = Object.entries(value).filter(([name]) => name !== part || left !== undefined);
  return Object.fromEntries(entries.map(([name, held]) => [name, name === part ? left : held]));
}

function usableValue<Value>(values: ConfigValues, section: ConfigSection<string, Value>): Value {
  const { value, faults } = checkSections(values, [section]);
  const [first] = faults;
  return first === undefined ? value[section.name] : usableValue(without(values, foundAtOf(first)) ?? {}, section);
}

export function readUserConfig<Value>(
  { path, content }: UserConfigFile,
  section: ConfigSection<string, Value>,
): UserConfigReading<Value> {
  const defaults = defaultValues([section])[section.name];
  if (content.kind === 'missing') return { kind: 'missing', value: defaults, faults: [], lines: [] };
  const layer = layerOf(path, content);
  if ('faults' in layer) return { kind: 'unreadable', value: defaults, ...layer };
  const { faults } = checkSections(layer.values, [section]);
  return { kind: 'read', value: usableValue(layer.values, section), ...reportOf(faults, layer) };
}
