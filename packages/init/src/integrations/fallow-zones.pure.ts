import type { Zones, ZoneSpec } from '../detect/facts.types.ts';
import type { JsonObject } from '../plan/plan.types.ts';

interface Zone extends JsonObject {
  name: string;
  patterns: string[];
  publicFiles: string[];
}

interface ZoneRule extends JsonObject {
  from: string;
  allow: string[];
  allowTypeOnly: string[];
}

interface ZoneModel {
  zones: Zone[];
  rules: ZoneRule[];
  noBuiltinZones: string[];
}

const zoneOf = (name: string, patterns: string[], publicFiles: string[] = []): Zone => ({
  name,
  patterns,
  publicFiles,
});
const ruleOf = (from: string, allow: string[], allowTypeOnly: string[] = []): ZoneRule => ({
  from,
  allow,
  allowTypeOnly,
});

const DEFAULT_ZONES: Zones = { source: { files: ['src/**'], mayImport: [], mayUseNode: false } };

const TEST_ZONE = 'tests';
export const TEST_GLOBS = ['**/*.test.{ts,tsx,mts,cts}', '**/*.spec.{ts,tsx,mts,cts}'];

const EXT = '{ts,tsx,mts,cts}';
const CLASSIFIERS = ['pure', 'impure', 'types'] as const;

const plainRule = ([name, { mayImport }]: [string, ZoneSpec]): ZoneRule => ruleOf(name, [name, ...mayImport]);

function plainModel(given: Zones): ZoneModel {
  const named = Object.entries(given);
  const zones = [zoneOf(TEST_ZONE, TEST_GLOBS), ...named.map(([name, { files }]) => zoneOf(name, [...files]))];
  const rules = [ruleOf(TEST_ZONE, Object.keys(given)), ...named.map(plainRule)];
  return { zones, rules, noBuiltinZones: [] };
}

function packageModel(given: Zones): ZoneModel {
  const model: ZoneModel = { zones: [], rules: [], noBuiltinZones: [] };
  for (const [pkg, spec] of Object.entries(given)) {
    const root = `src/packages/${pkg}`;
    const allowed = [pkg, ...spec.mayImport];
    model.zones.push(
      zoneOf(`${pkg}/scenarios`, [`${root}/tests/**`]),
      zoneOf(pkg, [`${root}/**`], [`${root}/*.${EXT}`]),
    );
    model.rules.push(ruleOf(`${pkg}/scenarios`, allowed), ruleOf(pkg, allowed));
    if (!spec.mayUseNode) model.noBuiltinZones.push(pkg);
  }
  return model;
}

export function classifierModel(): ZoneModel {
  const all = ['entry', 'pure', 'impure', 'types', TEST_ZONE];
  return {
    zones: [
      zoneOf(TEST_ZONE, TEST_GLOBS),
      ...CLASSIFIERS.map((part) => zoneOf(part, [`src/packages/**/*.${part}.${EXT}`])),
      zoneOf('entry', [`src/packages/*/*.${EXT}`]),
    ],
    rules: [
      ruleOf(TEST_ZONE, all),
      ruleOf('entry', ['entry', 'pure', 'impure', 'types']),
      ruleOf('impure', ['entry', 'pure', 'impure', 'types']),
      ruleOf('pure', ['entry', 'pure', 'types']),
      ruleOf('types', ['types'], ['entry', 'pure', 'impure']),
    ],
    noBuiltinZones: [],
  };
}

export function zoneModel(zones: Zones | undefined, hmod: boolean): ZoneModel {
  const given = zones && Object.keys(zones).length ? zones : undefined;
  if (hmod) return packageModel(given ?? {});
  return plainModel(given ?? DEFAULT_ZONES);
}
