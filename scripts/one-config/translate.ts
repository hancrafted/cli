import { type Document, isMap, isNode, isScalar, parseDocument, visit } from 'yaml';

type Values = Readonly<Record<string, unknown>>;

interface MovedKey {
  readonly from: string;
  readonly to: string;
  readonly change?: (value: unknown) => unknown;
}

const LONGEST_LINE = 100;

const SWITCH: Values = { on: true, off: false };

const MOVED_KEYS: Readonly<Record<string, readonly MovedKey[]>> = {
  project: [{ from: 'baseBranch', to: 'baseBranch' }],
  adr: [{ from: 'adrPacks', to: 'packs' }],
  slots: [{ from: 'slots', to: 'enabled', change: (value) => SWITCH[String(value)] ?? value }],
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

const isRecord = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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
  });
  return document.toString({ flowCollectionPadding: false, lineWidth: 0, singleQuote: true });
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
  const moved = keys.filter(({ from }) => old[from] !== undefined);
  return Object.fromEntries(moved.map(({ from, to, change = (value) => value }) => [to, change(old[from])]));
}

const sectionsOf = (old: Values, names: readonly string[]): Values =>
  Object.fromEntries(
    names
      .map((name) => [name, sectionOf(old, MOVED_KEYS[name] ?? [])] as const)
      .filter(([, section]) => Object.keys(section).length > 0),
  );

function refuseTaken(present: string, names: readonly string[]): void {
  const values: unknown = parseDocument(present).toJS();
  const taken = names.filter((name) => isRecord(values) && Object.hasOwn(values, name));
  if (taken.length > 0) throw new Error(`the new config has ${taken.join(', ')} already`);
}

export function migratedProject(text: string, { present, sections }: Target): Migrated | undefined {
  const old = parsed(text);
  if (!isRecord(old)) return { config: text, rest: undefined };
  const moved = sectionsOf(old, sections);
  if (Object.keys(moved).length === 0 && Object.keys(old).length > 0) return undefined;
  refuseTaken(present, Object.keys(moved));
  const keys = sections.flatMap((name) => MOVED_KEYS[name] ?? []).map(({ from }) => from);
  const isEmpty = Object.keys(old).every((key) => keys.includes(key));
  return { config: present + blockStyle(moved), rest: isEmpty ? undefined : keys.reduce(withoutKey, text) };
}

const renamed = (values: unknown, names: Readonly<Record<string, string>>): unknown =>
  isRecord(values)
    ? Object.fromEntries(Object.entries(values).map(([name, value]) => [names[name] ?? name, value]))
    : values;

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
