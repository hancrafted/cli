import { stepsFrom } from './old-steps.pure.ts';
import { isRecord, present } from './old-values.pure.ts';
import type { Values } from './old-values.types.ts';

type Translation = (old: Values) => Values | string | undefined;

export const OLD_CONFIG_FILE = 'harness.config.json';

const PLAN_OF_HOOK: Values = { 'pre-commit': 'commit', 'pre-push': 'push' };
const INTEGRATIONS: Values = { 'markdown-harness': 'markdown', eval: 'evals', 'eval-manual': 'evals-manual' };
const SWITCH: Values = { on: true, off: false };

const translated = (words: Values, value: unknown): unknown =>
  typeof value === 'string' && Object.hasOwn(words, value) ? words[value] : value;

const eachIn = (list: unknown, change: (item: unknown) => unknown): unknown =>
  Array.isArray(list) ? list.map(change) : list;

function zonesOf(old: unknown): unknown {
  if (!isRecord(old)) return old;
  const zones = Object.entries(old).map(([name, zone]) => [
    name,
    isRecord(zone)
      ? present({ files: zone.globs, mayImport: zone.allow, mayUseNode: zone.gate, pure: zone.pure })
      : zone,
  ]);
  return Object.fromEntries(zones);
}

const hooksOf = (old: unknown): unknown =>
  Array.isArray(old) ? Object.fromEntries(old.map((hook) => [hook, translated(PLAN_OF_HOOK, hook)])) : old;

const SECTIONS: Readonly<Record<string, Translation>> = {
  hancraftedVersion: ({ hancraftedVersion }) => (typeof hancraftedVersion === 'string' ? hancraftedVersion : undefined),
  project: ({ baseBranch, docsGlobs, docsFolders, zoneGlobs }) =>
    present({ baseBranch, documentFiles: docsGlobs, documentFolders: docsFolders, zones: zonesOf(zoneGlobs) }),
  adr: ({ adrPacks }) => present({ packs: adrPacks }),
  init: ({ integrations, oxlintRules, ciBinary }) =>
    present({
      integrations: eachIn(integrations, (id) => translated(INTEGRATIONS, id)),
      lintRules: oxlintRules,
      ciBinary,
    }),
  slots: ({ slots }) => present({ enabled: translated(SWITCH, slots) }),
  verify: (old) =>
    present({
      gitHooks: hooksOf(old.hooks),
      testBudgetMilliseconds: old.testBudgetMilliseconds,
      build:
        old.buildScript === null || old.buildScript === undefined
          ? undefined
          : present({ script: old.buildScript, inputFiles: old.buildGlobs }),
      mutation: present({
        minScorePercent: old.mutationMinScore,
        timeBudgetSeconds: old.mutationTimeBudgetSeconds,
      }),
      steps: stepsFrom(old.extraVerifySteps),
    }),
};

export function sectionsFromOldFile(old: unknown, names: readonly string[]): Values {
  const values = isRecord(old) ? old : {};
  const sections = names.flatMap((name) => {
    const section = Object.hasOwn(SECTIONS, name) ? SECTIONS[name](values) : undefined;
    return section === undefined ? [] : [[name, section] as const];
  });
  return Object.fromEntries(sections);
}
