import type { ZoneGlobs } from '../plan/facts.types.ts';
import type { Action, Integration } from '../plan/plan.types.ts';
import {
  CLASSIFIER_CONFIG_FILE,
  classifierConfig,
  FALLOW_VERSION,
  fallowConfig,
  hmodRulePack,
  ignoredPaths,
  RULE_PACK_FILE,
} from './fallow-template.pure.ts';

const CHECK = 'fallow dead-code';

const boundariesScript = (hmod: boolean): string =>
  hmod ? `${CHECK} && ${CHECK} --config ${CLASSIFIER_CONFIG_FILE}` : CHECK;

function hmodActions(zoneGlobs: ZoneGlobs | undefined, ignores: string[]): Action[] {
  return [
    { kind: 'writeFile', path: RULE_PACK_FILE, contents: hmodRulePack(zoneGlobs), overwrite: true },
    { kind: 'writeFile', path: CLASSIFIER_CONFIG_FILE, contents: classifierConfig(ignores), overwrite: true },
  ];
}

export const fallow: Integration = {
  id: 'fallow',
  label: 'fallow — dependency graph & module boundaries',

  plan(ctx) {
    const hmod = (ctx.answers.archgate?.packs ?? []).includes('hmod');
    const { zoneGlobs } = ctx.facts;
    const ignores = ignoredPaths(ctx);
    return [
      { kind: 'installDeps', dev: [`fallow@${FALLOW_VERSION}`] },
      { kind: 'writeFile', path: '.fallowrc.json', contents: fallowConfig(zoneGlobs, hmod, ignores), overwrite: true },
      ...(hmod ? hmodActions(zoneGlobs, ignores) : []),
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { boundaries: boundariesScript(hmod) } } },
    ];
  },
};
