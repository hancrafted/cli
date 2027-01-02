import type { Checked, ConfigSection, ShapeChecks } from '@hancrafted/config';

const PACKS = ['hmod', 'evl', 'hdoc'] as const;

export const ADR: ConfigSection<'adr', { readonly packs: readonly string[] }> = {
  name: 'adr',
  defaults: { packs: [] },
  check: (merged, shape) => {
    const adr = shape.record(merged, [], ['packs']);
    const packs = shape.list(adr.value.packs, ['packs'], (pack, key) => shape.choice(pack, key, PACKS));
    return { value: { packs: packs.value }, faults: [...adr.faults, ...packs.faults] };
  },
};

export const SLOTS: ConfigSection<'slots', { readonly enabled: boolean }> = {
  name: 'slots',
  defaults: { enabled: true },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['enabled']);
    const enabled = shape.flag(slots.value.enabled, ['enabled']);
    return { value: { enabled: enabled.value }, faults: [...slots.faults, ...enabled.faults] };
  },
};

export const MARKDOWN: ConfigSection<'markdown', { readonly folders: readonly string[] }> = {
  name: 'markdown',
  defaults: { indexes: { folders: {} } },
  check: (merged, shape) => {
    const markdown = shape.record(merged, [], ['indexes']);
    const indexes = shape.record(markdown.value.indexes, ['indexes'], ['folders']);
    const key = ['indexes', 'folders'];
    const folders = shape.record(indexes.value.folders, key, 'any');
    const names = Object.keys(folders.value).map((name) => shape.folder(name, key, [...key, name]));
    const settings = Object.entries(folders.value).map(([name, folder]) => shape.record(folder, [...key, name], []));
    return {
      value: { folders: names.map(({ value }) => value) },
      faults: [markdown, indexes, folders, ...names, ...settings].flatMap(({ faults }) => faults),
    };
  },
};

interface UserSlots {
  readonly profile: string;
  readonly profiles: Readonly<Record<string, number>>;
}

function profilesIn(raw: unknown, shape: ShapeChecks): Checked<UserSlots['profiles']> {
  const profiles = shape.record(raw, ['profiles'], 'any');
  const read = Object.entries(profiles.value).map(([name, entry]) => {
    const profile = shape.record(entry, ['profiles', name], ['cpuPercent']);
    const range = { least: 1, most: 100, whole: true };
    const percent = shape.number(profile.value.cpuPercent, ['profiles', name, 'cpuPercent'], range);
    return { name, value: percent.value, faults: [...profile.faults, ...percent.faults] };
  });
  return {
    value: Object.fromEntries(read.map(({ name, value }) => [name, value])),
    faults: [...profiles.faults, ...read.flatMap(({ faults }) => faults)],
  };
}

export const USER_SLOTS: ConfigSection<'slots', UserSlots> = {
  name: 'slots',
  defaults: { profile: 'shared', profiles: { shared: { cpuPercent: 75 } } },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['profile', 'profiles']);
    const profile = shape.text(slots.value.profile, ['profile']);
    const profiles = profilesIn(slots.value.profiles, shape);
    return {
      value: { profile: profile.value, profiles: profiles.value },
      faults: [slots, profile, profiles].flatMap(({ faults }) => faults),
    };
  },
};
