import { hooksIn } from '../config/config-choices.pure.ts';
import type { InitConfig } from '../config/init-config.types.ts';
import type { Answers, Settled } from './choices.types.ts';

export const answersOf = ({ integrations, packs, lintRules, gitHooks, ciBinary, suiteFolders }: Settled): Answers => ({
  integrations: [...integrations],
  ...(ciBinary === undefined ? {} : { ciBinary }),
  ...(suiteFolders === undefined ? {} : { suiteFolders }),
  archgate: { packs: [...packs] },
  oxlint: { rules: [...lintRules] },
  husky: { hooks: hooksIn(gitHooks), plans: gitHooks },
});

export function inferredLines(settled: Settled, { settings, gitHooks }: InitConfig): string[] {
  const { integrations } = settled;
  const line = (key: string, values: readonly string[]): string => `inferred ${key}: ${values.join(', ')}`;
  return [
    ...(settings.integrations === undefined ? [line('init.integrations', integrations)] : []),
    ...(settings.lintRules === undefined ? [line('init.lintRules', settled.lintRules)] : []),
    ...(gitHooks === undefined && integrations.includes('husky')
      ? [line('verify.gitHooks', hooksIn(settled.gitHooks))]
      : []),
  ];
}
