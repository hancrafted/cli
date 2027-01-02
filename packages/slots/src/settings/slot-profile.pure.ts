import type { SlotProfile, SlotProfileSelection, UserSettings, UserSlots } from './slot-profile.types.ts';
import { DEFAULT_PROFILE, PROFILE_FIELDS } from './slots-section.pure.ts';

const isAboveItsMaximum = ({ minTestSlots, maxTestSlots }: SlotProfile): boolean => minTestSlots > maxTestSlots;

const ordered = (profile: SlotProfile): SlotProfile =>
  isAboveItsMaximum(profile) ? { ...profile, minTestSlots: profile.maxTestSlots } : profile;

const loweredIn = ({ profiles }: UserSlots): string[] =>
  Object.entries(profiles)
    .filter(([, profile]) => isAboveItsMaximum(profile))
    .map(
      ([name, { minTestSlots, maxTestSlots }]) =>
        `slot profile ${name}: minTestSlots ${minTestSlots} lowered to maxTestSlots ${maxTestSlots}`,
    );

export function slotProfileOf(user: UserSlots, forced: string | undefined): SlotProfileSelection {
  const { source, name } = forced
    ? { source: 'HANCRAFTED_SLOT_PROFILE', name: forced }
    : { source: 'slots.profile', name: user.profile };
  const isKnown = Object.hasOwn(user.profiles, name);
  const used = isKnown ? name : DEFAULT_PROFILE;
  const unknown = `${source} ${JSON.stringify(name)} is not a slot profile, using ${DEFAULT_PROFILE}`;
  return {
    name: used,
    profile: ordered(user.profiles[used]),
    problems: isKnown ? loweredIn(user) : [...loweredIn(user), unknown],
  };
}

const numbersOf = (profile: SlotProfile): string =>
  PROFILE_FIELDS.map((field) => `${field} ${profile[field]}`).join(', ');

export const slotChoicesOf = ({ profiles }: UserSlots) =>
  Object.entries(profiles).map(([name, profile]) => ({ name, numbers: numbersOf(ordered(profile)) }));

const ignoredIn = ({ kind, faults, lines }: UserSettings): string[] =>
  kind === 'unreadable'
    ? lines.map((line) => `${line}; the whole file is ignored`)
    : faults.map(({ key, wayOut }) => `${key.join('.')} ignored: ${wayOut}`);

export const brokenSlotLines = ({ path, faults }: UserSettings): string[] =>
  faults
    .filter(({ key }) => key[0] === 'slots')
    .toSorted((one, other) => one.line - other.line)
    .map(({ key, line, wayOut }) => `${path}:${line}: ${key.join('.')} ${wayOut}`);

export function describeSlotProfile(
  { name, profile, problems }: SlotProfileSelection,
  applied: boolean,
  settings: UserSettings,
): string[] {
  const idle = applied ? '' : ' (not applied while the pool is off)';
  const absent = settings.kind === 'missing' ? ' (not found, using defaults)' : '';
  return [
    `slot profile: ${name}${idle}: ${numbersOf(profile)}`,
    ...[...ignoredIn(settings), ...problems].map((problem) => `  ${problem}`),
    `slot settings: ${settings.path}${absent}`,
  ];
}
