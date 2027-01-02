import { type Document, isMap, isNode, isScalar, isSeq, parseDocument, visit } from 'yaml';

import { stepsFrom } from './steps.ts';

type Values = Readonly<Record<string, unknown>>;

interface MovedKey {
  readonly from: string;
  readonly to: string;
  readonly change?: (value: unknown, old: Values) => unknown;
}

const LONGEST_LINE = 100;

const isRecord = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const SWITCH: Values = { on: true, off: false };

const ZONE_KEYS: Readonly<Record<string, string>> = {
  globs: 'files',
  allow: 'mayImport',
  gate: 'mayUseNode',
  pure: 'pure',
};
const PLAN_OF_HOOK: Values = { 'pre-commit': 'commit', 'pre-push': 'push' };

const renamed = (values: unknown, names: Readonly<Record<string, string>>): unknown =>
  isRecord(values)
    ? Object.fromEntries(Object.entries(values).map(([name, value]) => [names[name] ?? name, value]))
    : values;

const zonesOf = (zones: unknown): unknown =>
  isRecord(zones)
    ? Object.fromEntries(Object.entries(zones).map(([name, zone]) => [name, renamed(zone, ZONE_KEYS)]))
    : zones;

const hooksOf = (hooks: unknown): unknown =>
  Array.isArray(hooks) && hooks.length > 0
    ? Object.fromEntries(hooks.map((hook: string) => [hook, PLAN_OF_HOOK[hook] ?? hook]))
    : undefined;

const NEW_IDS: Values = { 'markdown-harness': 'markdown', eval: 'evals', 'eval-manual': 'evals-manual' };

const withNewIds = (ids: unknown): unknown => (Array.isArray(ids) ? ids.map((id: string) => NEW_IDS[id] ?? id) : ids);

const MOVED_KEYS: Readonly<Record<string, readonly MovedKey[]>> = {
  project: [
    { from: 'baseBranch', to: 'baseBranch' },
    { from: 'docsGlobs', to: 'documentFiles' },
    { from: 'docsFolders', to: 'documentFolders' },
    { from: 'zoneGlobs', to: 'zones', change: zonesOf },
  ],
  adr: [{ from: 'adrPacks', to: 'packs' }],
  init: [
    { from: 'integrations', to: 'integrations', change: withNewIds },
    { from: 'oxlintRules', to: 'lintRules' },
    { from: 'ciBinary', to: 'ciBinary' },
  ],
  slots: [{ from: 'slots', to: 'enabled', change: (value) => SWITCH[String(value)] ?? value }],
  verify: [
    { from: 'hooks', to: 'gitHooks', change: hooksOf },
    { from: 'testBudgetMilliseconds', to: 'testBudgetMilliseconds' },
    { from: 'buildScript', to: 'build.script' },
    {
      from: 'buildGlobs',
      to: 'build.inputFiles',
      change: (files, { buildScript }) => (buildScript ? files : undefined),
    },
    { from: 'mutationMinScore', to: 'mutation.minScorePercent' },
    { from: 'mutationTimeBudgetSeconds', to: 'mutation.timeBudgetSeconds' },
    { from: 'extraVerifySteps', to: 'steps', change: stepsFrom },
  ],
};

const GONE_KEYS: Readonly<Record<string, readonly string[]>> = {
  project: ['packageGlob', 'adrExemptions', 'adrExemptionUnits'],
  init: ['huskyHooks', 'hancraftedVersion', 'sourceGlobs', 'jsdocGlobs'],
};

const PROFILE_FIELDS: Readonly<Record<string, string>> = {
  pushReserve: 'pushReserveSlots',
  toolMaximum: 'maxToolSlots',
  testMinimum: 'minTestSlots',
  testMaximum: 'maxTestSlots',
};

export interface Migrated {
  readonly config: string;
  readonly rest: string | undefined;
}

interface Target {
  readonly present: string;
  readonly sections: readonly string[];
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function withShortLists(document: Document): string {
  visit(document, {
    Seq: (_key, node) => {
      const isShort = JSON.stringify(node.toJSON()).length <= LONGEST_LINE;
      if (isShort && node.items.every(isScalar)) node.flow = true;
    },
    Map: (_key, node, path) => {
      const isShort = JSON.stringify(node.toJSON()).length <= LONGEST_LINE;
      if (isShort && isSeq(path.at(-1))) node.flow = true;
    },
  });
  const text = document.toString({ flowCollectionPadding: false, lineWidth: 0, singleQuote: true });
  return text.replaceAll(/^( *- )\{(.*)\}$/gm, '$1{ $2 }');
}

function blockStyle(values: Values): string {
  if (Object.keys(values).length === 0) return '';
  const document = parseDocument(JSON.stringify(values));
  visit(document, {
    Collection: (_key, node) => {
      node.flow = false;
    },
    Scalar: (_key, node) => {
      delete node.type;
    },
  });
  return withShortLists(document);
}

function placesIn(text: string): { name: unknown; from: number; to: number }[] {
  const { contents } = parseDocument(text);
  if (!isMap(contents)) return [];
  return contents.items.map(({ key, value }) => {
    if (!isNode(key) || !isNode(value) || !key.range || !value.range) throw new Error('a key has no place');
    return { name: key.toJSON(), from: key.range[0], to: value.range[1] };
  });
}

function withoutKey(text: string, key: string): string {
  const places = placesIn(text);
  const at = places.findIndex(({ name }) => name === key);
  if (at === -1) return text;
  const next = places.at(at + 1);
  if (next !== undefined) return text.slice(0, places[at].from) + text.slice(next.from);
  const end = at === 0 ? places[at].from : places[at - 1].to;
  return text.slice(0, end) + text.slice(places[at].to);
}

function sectionOf(old: Values, keys: readonly MovedKey[]): Values {
  const section: Record<string, unknown> = {};
  for (const { from, to, change = (value: unknown) => value } of keys) {
    const value = old[from] === undefined ? undefined : change(old[from], old);
    const [name, inner] = to.split('.');
    if (value === undefined || value === null) continue;
    section[name] = inner === undefined ? value : { ...(section[name] as Values | undefined), [inner]: value };
  }
  return section;
}

const sectionsOf = (old: Values, names: readonly string[]): Values =>
  Object.fromEntries(
    names
      .map((name) => [name, sectionOf(old, MOVED_KEYS[name] ?? [])] as const)
      .filter(([, section]) => Object.keys(section).length > 0),
  );

function withSetup(sections: Values, { huskyHooks, hancraftedVersion }: Values): Values {
  const gitHooks = hooksOf(huskyHooks);
  return {
    ...(hancraftedVersion === undefined ? {} : { hancraftedVersion }),
    ...sections,
    ...(gitHooks === undefined ? {} : { verify: { ...(sections.verify as Values | undefined), gitHooks } }),
  };
}

function refuseTaken(present: string, names: readonly string[]): void {
  const values: unknown = parseDocument(present).toJS();
  const taken = names.filter((name) => isRecord(values) && Object.hasOwn(values, name));
  if (taken.length > 0) throw new Error(`the new config has ${taken.join(', ')} already`);
}

export function migratedProject(text: string, { present, sections }: Target): Migrated | undefined {
  const old = parsed(text);
  if (!isRecord(old)) return { config: text, rest: undefined };
  const named = sectionsOf(old, sections);
  const moved = sections.includes('init') ? withSetup(named, old) : named;
  const keys = sections.flatMap((name) => [
    ...(MOVED_KEYS[name] ?? []).map(({ from }) => from),
    ...(GONE_KEYS[name] ?? []),
  ]);
  if (Object.keys(old).length > 0 && !keys.some((key) => Object.hasOwn(old, key))) return undefined;
  refuseTaken(present, Object.keys(moved));
  const isEmpty = Object.keys(old).every((key) => keys.includes(key));
  return { config: present + blockStyle(moved), rest: isEmpty ? undefined : keys.reduce(withoutKey, text) };
}

const withNewFields = (profiles: unknown): unknown =>
  isRecord(profiles)
    ? Object.fromEntries(Object.entries(profiles).map(([name, profile]) => [name, renamed(profile, PROFILE_FIELDS)]))
    : profiles;

function slotsOf({ slotProfile, slotProfiles }: Values): Values {
  return {
    ...(slotProfile === undefined ? {} : { profile: slotProfile }),
    ...(slotProfiles === undefined ? {} : { profiles: withNewFields(slotProfiles) }),
  };
}

export function migratedUser(text: string, present: string): Migrated {
  const old = parsed(text);
  if (!isRecord(old)) return { config: text, rest: undefined };
  const { slotProfile: _profile, slotProfiles: _profiles, ...others } = old;
  const slots = slotsOf(old);
  const values = Object.keys(slots).length === 0 ? others : { ...others, slots };
  return { config: present + blockStyle(values), rest: undefined };
}
