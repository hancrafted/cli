export type ZoneSpec = { globs: string[]; allow: string[]; gate?: boolean; pure?: boolean };
export type ZoneGlobs = Record<string, ZoneSpec>;

type Json = Record<string, unknown>;
type Zone = { name: string; patterns: string[] };
type Rule = { from: string; allow: string[] };
type Call = { from: string; callee: string[] };
type Entry = { name: string; patterns: string[]; parent?: string };

export type FallowConfig = {
  $schema: string;
  entry: string[];
  ignorePatterns: string[];
  ignoreBinaries: string[];
  ignoreExports: { file: string; exports: string[] }[];
  rules: Record<string, string>;
  boundaries: {
    zones: Zone[];
    rules: Rule[];
    coverage: { requireAllFiles: boolean };
    calls: { forbidden: Call[] };
  };
};

const SCHEMA = './node_modules/fallow/schema.json';
const SCRIPTS_RUN_BY_THE_SHELL = [
  'scripts/subagent-context.ts',
  'scripts/claude-stand-in.mjs',
  'scripts/claude-tracing/{nest,receiver}.mjs',
  'scripts/{cleanup-on-merged,one-config/{markdown,migrate}}.ts',
  'scripts/eval-strip/eval-strip.mjs',
  'scripts/fake-cli-baseline/rows.mjs',
  'packages/{init/acceptance/support/npm-install,slots/acceptance/support/racing-process}.ts',
];
const SKILL_ENTRY = [
  'skills/*/scripts/*.ts',
  'skills/*/evals/*.ts',
  'skills/drive/scripts/harness/claude/adapter.ts',
  'evals/harness/testing/judge-provider.ts',
];
const ENTRY = ['vitest.{slow,live,acceptance}.config.ts', ...SCRIPTS_RUN_BY_THE_SHELL, ...SKILL_ENTRY];
const IGNORE_PATTERNS = [
  'packages/adr/packs/rules.d.ts',
  'packages/evals/assets/**',
  '.archgate/**',
  'packages/markdown/skills/**',
  '.claude/**',
  '.agents/**',
  '.worktrees/**',
  '{skills/to-review/evals/cases,{packages,tooling}/*/acceptance/{cases,projects}}/**',
];
const IGNORE_EXPORTS = ['skills/**', 'evals/**'].map((file) => ({ file, exports: ['*'] }));
const IGNORE_BINARIES = ['actionlint', 'claude', 'hancrafted'];
const RULES = {
  'circular-dependencies': 'error',
  'package-cycle': 'error',
  'unused-files': 'error',
  'unused-types': 'off',
};
const PURE_BANS = ['Date', 'Date.now', 'Math.random', 'process.*'];
const PROCESS_BAN = ['process.*'];
const DEEP = '/**';
const PURE_SUFFIX = ':pure';

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const same = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

const packageOf = (zone: string): string => zone.split(':')[0];

function listOf(value: unknown, where: string, what: string): string[] {
  if (!isStringList(value)) throw new Error(`${where} must be ${what}`);
  return value;
}

function flagOf(raw: Json, name: 'gate' | 'pure', where: string): Partial<Record<'gate' | 'pure', boolean>> {
  const value = raw[name];
  if (value === undefined) return {};
  if (typeof value !== 'boolean') throw new Error(`${where}.${name} must be true or false`);
  return { [name]: value };
}

function specOf(name: string, raw: unknown): ZoneSpec {
  const where = `zoneGlobs.${name}`;
  if (!isRecord(raw)) throw new Error(`${where} must be an object`);
  const globs = listOf(raw.globs, `${where}.globs`, 'a non-empty list of globs');
  if (globs.length === 0) throw new Error(`${where}.globs must be a non-empty list of globs`);
  const allow = listOf(raw.allow ?? [], `${where}.allow`, 'a list of zone names');
  return { globs, allow, ...flagOf(raw, 'gate', where), ...flagOf(raw, 'pure', where) };
}

export function zoneGlobsOf(raw: unknown): ZoneGlobs {
  if (!isRecord(raw)) throw new Error('zoneGlobs must be an object of zones');
  return Object.fromEntries(Object.entries(raw).map(([name, spec]) => [name, specOf(name, spec)]));
}

export function packageGlobsOf(raw: unknown): string[] {
  const list = typeof raw === 'string' ? [raw] : raw;
  if (!isStringList(list) || list.length === 0) throw new Error('packageGlob must be a folder glob or a list of them');
  return list;
}

function assertKnownAllows(zones: ZoneGlobs): void {
  for (const [name, spec] of Object.entries(zones)) {
    const missing = spec.allow.find((other) => !(other in zones));
    if (missing !== undefined) throw new Error(`zoneGlobs.${name}.allow: '${missing}' is no zone in zoneGlobs`);
  }
}

function overlaps(base: readonly string[], pattern: readonly string[]): boolean {
  const shared = Math.min(base.length, pattern.length);
  return base.slice(0, shared).every((segment, index) => pattern[index] === '*' || pattern[index] === segment);
}

function pureGlobs(spec: ZoneSpec, packageGlobs: readonly string[]): string[] {
  return spec.globs
    .filter((glob) => glob.endsWith(DEEP))
    .map((glob) => glob.slice(0, -DEEP.length))
    .filter((base) => packageGlobs.some((packageGlob) => overlaps(base.split('/'), packageGlob.split('/'))))
    .map((base) => `${base}/**/*.pure.ts`);
}

function entriesOf(zones: ZoneGlobs, packageGlobs: readonly string[]): Entry[] {
  return Object.entries(zones).flatMap(([name, spec]): Entry[] => {
    const own = { name, patterns: spec.globs };
    const pure = pureGlobs(spec, packageGlobs);
    return pure.length > 0 ? [{ name: `${name}${PURE_SUFFIX}`, patterns: pure, parent: name }, own] : [own];
  });
}

const escapeRegExp = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

function globMatcher(glob: string): RegExp {
  const parts = glob.split(/(\*\*|\*)/).map((part) => {
    if (part === '**') return '.*';
    return part === '*' ? '[^/]*' : escapeRegExp(part);
  });
  return new RegExp(`^${parts.join('')}$`);
}

const covers = (broad: Entry, narrow: Entry): boolean =>
  narrow.patterns.every((glob) => broad.patterns.some((pattern) => globMatcher(pattern).test(glob)));

function assertNoShadow(entries: readonly Entry[]): void {
  entries.forEach((narrow, index) => {
    const broad = entries.slice(0, index).find((earlier) => covers(earlier, narrow));
    if (broad === undefined) return;
    throw new Error(
      `zoneGlobs: zone '${narrow.parent ?? narrow.name}' is listed after '${broad.name}', which already matches every file it names; list the narrower zone first`,
    );
  });
}

function siblingOf(entry: Entry, hasPure: ReadonlySet<string>): string[] {
  if (entry.parent !== undefined) return [entry.parent];
  return hasPure.has(entry.name) ? [`${entry.name}${PURE_SUFFIX}`] : [];
}

function ruleOf(entry: Entry, zones: ZoneGlobs, hasPure: ReadonlySet<string>): Rule {
  const allowed = zones[entry.parent ?? entry.name].allow.flatMap((name) =>
    hasPure.has(name) ? [name, `${name}${PURE_SUFFIX}`] : [name],
  );
  return { from: entry.name, allow: [...new Set([...allowed, ...siblingOf(entry, hasPure)])] };
}

function reachesPlatform(name: string, zones: ZoneGlobs): boolean {
  const { gate, allow } = zones[name];
  return gate === true || allow.some((other) => zones[other].gate === true && packageOf(other) !== packageOf(name));
}

function calleesOf(entry: Entry, zones: ZoneGlobs, hasPure: ReadonlySet<string>): string[] | undefined {
  if (entry.parent !== undefined || zones[entry.name].pure === true) return [...PURE_BANS];
  if (hasPure.has(entry.name) && !reachesPlatform(entry.name, zones)) return [...PROCESS_BAN];
  return undefined;
}

export function fallowConfigOf(zones: ZoneGlobs, packageGlobs: readonly string[]): FallowConfig {
  assertKnownAllows(zones);
  const entries = entriesOf(zones, packageGlobs);
  assertNoShadow(entries);
  const hasPure = new Set(entries.flatMap((entry) => (entry.parent === undefined ? [] : [entry.parent])));
  const forbidden = entries.flatMap((entry): Call[] => {
    const callee = calleesOf(entry, zones, hasPure);
    return callee === undefined ? [] : [{ from: entry.name, callee }];
  });
  return {
    $schema: SCHEMA,
    entry: [...ENTRY],
    ignorePatterns: [...IGNORE_PATTERNS],
    ignoreBinaries: [...IGNORE_BINARIES],
    ignoreExports: [...IGNORE_EXPORTS],
    rules: { ...RULES },
    boundaries: {
      zones: entries.map(({ name, patterns }) => ({ name, patterns })),
      rules: entries.map((entry) => ruleOf(entry, zones, hasPure)),
      coverage: { requireAllFiles: true },
      calls: { forbidden },
    },
  };
}

const asList = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

type Keyed = { label: string; field: 'name' | 'from' };

function keyedDrift({ label, field }: Keyed, current: unknown, expected: readonly Json[]): string[] {
  const have = new Map(asList(current).map((item) => [String(item[field]), item]));
  const want = new Map(expected.map((item) => [String(item[field]), item]));
  return [
    ...[...want.keys()].filter((key) => !have.has(key)).map((key) => `${label} missing from .fallowrc.json: ${key}`),
    ...[...have.keys()].filter((key) => !want.has(key)).map((key) => `${label} not in zoneGlobs: ${key}`),
    ...[...want]
      .filter(([key, item]) => have.has(key) && !same(have.get(key), item))
      .map(([key]) => `${label} differs: ${key}`),
  ];
}

const SECTION_KEYS = new Set(['zones', 'rules', 'calls']);

function flatten(config: Json): Json {
  const boundaries = isRecord(config.boundaries) ? config.boundaries : {};
  const top = Object.entries(config).filter(([key]) => key !== 'boundaries');
  const nested = Object.entries(boundaries)
    .filter(([key]) => !SECTION_KEYS.has(key))
    .map(([key, value]) => [`boundaries.${key}`, value]);
  return Object.fromEntries([...top, ...nested]);
}

function otherDrift(current: Json, expected: FallowConfig): string[] {
  const have = flatten(current);
  const want = flatten(expected);
  const keys = new Set([...Object.keys(want), ...Object.keys(have)]);
  return [...keys].filter((key) => !same(have[key], want[key])).map((key) => `${key} differs`);
}

export function describeDrift(current: unknown, expected: FallowConfig): string[] {
  if (!isRecord(current)) return ['.fallowrc.json is not a JSON object'];
  const boundaries = isRecord(current.boundaries) ? current.boundaries : {};
  const calls = isRecord(boundaries.calls) ? boundaries.calls.forbidden : undefined;
  return [
    ...keyedDrift({ label: 'zone', field: 'name' }, boundaries.zones, expected.boundaries.zones),
    ...keyedDrift({ label: 'rule', field: 'from' }, boundaries.rules, expected.boundaries.rules),
    ...keyedDrift({ label: 'call ban', field: 'from' }, calls, expected.boundaries.calls.forbidden),
    ...otherDrift(current, expected),
  ];
}
