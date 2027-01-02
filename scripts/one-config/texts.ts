type Names = readonly (readonly [RegExp, string])[];

const NAMES: Readonly<Record<string, Names>> = {
  adr: [[/harness\.config\.json/g, 'hancrafted.config.yaml']],
  verify: [[/(?<!-)\bharness\.config\.json\b/g, 'hancrafted.config.yaml']],
  init: [
    [/^write {2}markdown-harness\.config\.yaml \(unless it exists\)\n/gm, ''],
    [/(?<!-)\bharness\.config\.json\b/g, 'hancrafted.config.yaml'],
    [/\bmarkdown-harness\.config\.yaml\b/g, 'hancrafted.config.yaml'],
    [/\bjson:hancrafted\.config\.yaml#\/hancraftedVersion\b/g, 'yaml:hancrafted.config.yaml#/hancraftedVersion'],
    [/\bjson:hancrafted\.config\.yaml#\/integrations\b/g, 'yaml:hancrafted.config.yaml#/init/integrations'],
    [/\bjson:hancrafted\.config\.yaml#\/oxlintRules\b/g, 'yaml:hancrafted.config.yaml#/init/lintRules'],
    [/\bjson:hancrafted\.config\.yaml#\/huskyHooks\b/g, 'yaml:hancrafted.config.yaml#/verify/gitHooks'],
    [/^( {2}|setup: )markdown-harness\b/gm, '$1markdown'],
    [/^ {2}eval(?=(?:-manual)? — )/gm, '  evals'],
    [/\beval(?= (?:changes|added) )/g, 'evals'],
  ],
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
