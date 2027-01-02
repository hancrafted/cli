type Names = readonly (readonly [RegExp, string])[];

const NAMES: Readonly<Record<string, Names>> = {
  adr: [[/harness\.config\.json/g, 'hancrafted.config.yaml']],
  verify: [[/(?<!-)\bharness\.config\.json\b/g, 'hancrafted.config.yaml']],
  slots: [
    [/hancrafted\/config\.json/g, 'hancrafted/hancrafted.config.yaml'],
    [/\bslotProfiles\b/g, 'slots.profiles'],
    [/\bslotProfile\b/g, 'slots.profile'],
    [/\bpushReserve\b/g, 'pushReserveSlots'],
    [/\btoolMaximum\b/g, 'maxToolSlots'],
    [/\btestMinimum\b/g, 'minTestSlots'],
    [/\btestMaximum\b/g, 'maxTestSlots'],
  ],
};

export const withNewNames = (text: string, sections: readonly string[]): string =>
  sections
    .flatMap((section) => NAMES[section] ?? [])
    .reduce((changed, [old, name]) => changed.replaceAll(old, name), text);
