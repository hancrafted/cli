import type { Answers, IntegrationId } from './plan.types.ts';
import { DEFAULT_HOOKS } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { registry } from './registry.pure.ts';

export function fullPreset(): Answers {
  return {
    integrations: registry.map((integration) => integration.id),
    archgate: { packs: [] },
    oxlint: { rules: ALL_CLEAN_CODE_RULES },
    husky: { hooks: DEFAULT_HOOKS },
  };
}

export function deselect(answers: Answers, ids: readonly IntegrationId[]): Answers {
  const keeps = (id: IntegrationId): boolean => !ids.includes(id);
  return {
    integrations: answers.integrations.filter(keeps),
    ...(keeps('archgate') && answers.archgate ? { archgate: answers.archgate } : {}),
    ...(keeps('oxlint') && answers.oxlint ? { oxlint: answers.oxlint } : {}),
    ...(keeps('husky') && answers.husky ? { husky: answers.husky } : {}),
  };
}
