import type { AbsolutePath, FsRead } from '@hancrafted/kernel';

import type { ResolvedSlotProfile, SlotProfile, SlotProfileSelection, UserSettings } from './slot-profile.types.ts';

const DEFAULT_NAME = 'shared';

const BUILT_IN = new Map<string, SlotProfile>([
  [DEFAULT_NAME, { cpuPercent: 75, pushReserve: 2, toolMaximum: 2, testMinimum: 3, testMaximum: 4 }],
  ['agents', { cpuPercent: 100, pushReserve: 2, toolMaximum: 2, testMinimum: 3, testMaximum: 4 }],
]);

const RANGES: Readonly<Record<keyof SlotProfile, { readonly least: number; readonly most: number }>> = {
  cpuPercent: { least: 1, most: 100 },
  pushReserve: { least: 0, most: Number.MAX_SAFE_INTEGER },
  toolMaximum: { least: 1, most: Number.MAX_SAFE_INTEGER },
  testMinimum: { least: 1, most: Number.MAX_SAFE_INTEGER },
  testMaximum: { least: 1, most: Number.MAX_SAFE_INTEGER },
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parsed(text: string): { readonly values: unknown } | undefined {
  try {
    return { values: JSON.parse(text) };
  } catch {
    return undefined;
  }
}

export function userSettingsOf(path: AbsolutePath, file: FsRead): UserSettings {
  const none = { path, values: undefined };
  if (file.kind === 'missing') return { ...none, found: false, problems: [] };
  const ignored = (broken: string) => ({ ...none, found: true, broken, problems: [`${path} ignored: ${broken}`] });
  if (file.kind === 'failed') return ignored(`it cannot be read (${file.code})`);
  const json = parsed(file.text);
  if (json === undefined) return ignored('it is not valid JSON');
  return isRecord(json.values)
    ? { path, found: true, values: json.values, problems: [] }
    : ignored('it is not an object');
}

function fieldProblem(field: string, value: unknown): string | undefined {
  if (!Object.hasOwn(RANGES, field)) return 'it is not a profile field';
  const { least, most } = RANGES[field as keyof SlotProfile];
  const valid = Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
  return valid
    ? undefined
    : `${JSON.stringify(value)} is not a whole number from ${least}${most === Number.MAX_SAFE_INTEGER ? '' : ` to ${most}`}`;
}

function overridden(name: string, entry: unknown, base: SlotProfile): ResolvedSlotProfile {
  if (entry === undefined) return { profile: base, problems: [] };
  if (!isRecord(entry)) return { profile: base, problems: [`slotProfiles.${name} ignored: it is not an object`] };
  const accepted: Record<string, unknown> = {};
  const problems: string[] = [];
  for (const [field, value] of Object.entries(entry)) {
    const problem = fieldProblem(field, value);
    if (problem === undefined) accepted[field] = value;
    else problems.push(`slotProfiles.${name}.${field} ignored: ${problem}`);
  }
  return { profile: { ...base, ...(accepted as Partial<SlotProfile>) }, problems };
}

function ordered(name: string, { profile, problems }: ResolvedSlotProfile): ResolvedSlotProfile {
  const { testMinimum, testMaximum } = profile;
  if (testMinimum <= testMaximum) return { profile, problems };
  const lowered = `slot profile ${name}: testMinimum ${testMinimum} lowered to testMaximum ${testMaximum}`;
  return { profile: { ...profile, testMinimum: testMaximum }, problems: [...problems, lowered] };
}

function profileTable(configured: unknown) {
  const entries = new Map(isRecord(configured) ? Object.entries(configured) : []);
  const table = new Map<string, ResolvedSlotProfile>();
  for (const name of new Set([...BUILT_IN.keys(), ...entries.keys()])) {
    const base = BUILT_IN.get(name) ?? (table.get(DEFAULT_NAME) as ResolvedSlotProfile).profile;
    table.set(name, ordered(name, overridden(name, entries.get(name), base)));
  }
  const problems = [...table.values()].flatMap((resolved) => resolved.problems);
  if (configured !== undefined && !isRecord(configured)) problems.push('slotProfiles ignored: it is not an object');
  return { table, problems };
}

function requestedName(configured: unknown, forced: string | undefined) {
  if (forced !== undefined && forced !== '') return { source: 'HANCRAFTED_SLOT_PROFILE', name: forced };
  return { source: 'slotProfile', name: configured ?? DEFAULT_NAME };
}

export function slotProfileOf(config: unknown, forced: string | undefined): SlotProfileSelection {
  const { slotProfile, slotProfiles } = isRecord(config) ? config : {};
  const { table, problems } = profileTable(slotProfiles);
  const requested = requestedName(slotProfile, forced);
  const known = typeof requested.name === 'string' && table.has(requested.name);
  const name = known ? (requested.name as string) : DEFAULT_NAME;
  const unknown = `${requested.source} ${JSON.stringify(requested.name)} is not a slot profile, using ${DEFAULT_NAME}`;
  const { profile } = table.get(name) as ResolvedSlotProfile;
  return { name, profile, problems: known ? problems : [...problems, unknown] };
}

const numbersOf = (profile: SlotProfile): string =>
  (Object.keys(RANGES) as (keyof SlotProfile)[]).map((field) => `${field} ${profile[field]}`).join(', ');

export function slotChoicesOf({ broken, values }: UserSettings) {
  if (broken !== undefined) return { kind: 'broken' as const, reason: broken };
  const kept = isRecord(values) ? values : {};
  const profiles = [...profileTable(kept.slotProfiles).table].map(([name, { profile }]) => ({
    name,
    numbers: numbersOf(profile),
  }));
  return { kind: 'usable' as const, values: kept, current: slotProfileOf(kept, undefined).name, profiles };
}

export function describeSlotProfile(
  { name, profile, problems }: SlotProfileSelection,
  applied: boolean,
  settings: UserSettings,
): string[] {
  const idle = applied ? '' : ' (not applied while the pool is off)';
  const reported = [...settings.problems, ...problems].map((problem) => `  ${problem}`);
  const absent = settings.found ? '' : ' (not found, using defaults)';
  return [
    `slot profile: ${name}${idle}: ${numbersOf(profile)}`,
    ...reported,
    `slot settings: ${settings.path}${absent}`,
  ];
}
