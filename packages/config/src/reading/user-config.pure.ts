import { parseConfig } from '../document/config-document.pure.ts';
import type { ConfigValues, LocatedFault } from '../document/config-document.types.ts';
import { isRecord } from '../document/record.pure.ts';
import type { ConfigKey, ConfigSection } from '../section/section.types.ts';
import { checkSections, located, placeOf } from './check-sections.pure.ts';
import { unreadFault } from './config-file.pure.ts';
import { faultLines } from './fault-lines.pure.ts';
import type { UserConfigFile, UserConfigReading } from './reading.types.ts';

function without(value: unknown, [part, ...below]: ConfigKey): ConfigValues | undefined {
  if (!isRecord(value) || typeof part !== 'string' || !Object.hasOwn(value, part)) return undefined;
  const left = without(value[part], below);
  const entries = Object.entries(value).filter(([name]) => name !== part || left !== undefined);
  return Object.fromEntries(entries.map(([name, held]) => [name, name === part ? left : held]));
}

function usableValue<Value>(values: ConfigValues, section: ConfigSection<string, Value>): Value {
  const { value, faults } = checkSections(values, [section]);
  if (faults.length === 0 || Object.keys(values).length === 0) return value[section.name];
  return usableValue(without(values, placeOf(faults[0])) ?? {}, section);
}

export function readUserConfig<Value>(
  { path, content }: UserConfigFile,
  section: ConfigSection<string, Value>,
): UserConfigReading<Value> {
  const answer = (kind: UserConfigReading<Value>['kind'], values: ConfigValues, faults: readonly LocatedFault[]) => ({
    kind,
    value: usableValue(values, section),
    faults: faults.map(({ fault }) => fault),
    lines: faultLines(path, faults),
  });
  if (content.kind === 'missing') return answer('missing', {}, []);
  if (content.kind === 'failed') return answer('unreadable', {}, [unreadFault(content)]);
  const document = parseConfig(content.text);
  if (document.kind === 'broken') return answer('unreadable', {}, document.faults);
  return answer('read', document.values, located(checkSections(document.values, [section]).faults, document));
}
