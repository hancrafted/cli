import { DEFAULT_HOOKS } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { Answers, GitHookPlans, HuskyHook } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import type { ConfigChoice } from './config-choices.types.ts';
import type { InitConfig } from './init-config.types.ts';

export const CONFIG_FILE = 'hancrafted.config.yaml';

const INTEGRATIONS = '/init/integrations';
const LINT_RULES = '/init/lintRules';
const GIT_HOOKS = '/verify/gitHooks';
export const PINNED_VERSION = '/hancraftedVersion';

const PLAN_OF_HOOK: GitHookPlans = { 'pre-commit': 'commit', 'pre-push': 'push' };

export const plansFor = (hooks: readonly HuskyHook[]): GitHookPlans => ({
  'pre-commit': hooks.includes('pre-commit') && PLAN_OF_HOOK['pre-commit'],
  'pre-push': hooks.includes('pre-push') && PLAN_OF_HOOK['pre-push'],
});

export const hooksIn = (plans: GitHookPlans): HuskyHook[] => DEFAULT_HOOKS.filter((hook) => plans[hook] !== false);

const hookPlansOf = ({ husky }: Answers): GitHookPlans => husky?.plans ?? plansFor(husky?.hooks ?? DEFAULT_HOOKS);

export const choicesIn = (answers: Answers): ConfigChoice[] => [
  { pointer: INTEGRATIONS, value: answers.integrations },
  { pointer: LINT_RULES, value: answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES },
  { pointer: GIT_HOOKS, value: has({ answers }, 'husky') ? { ...hookPlansOf(answers) } : {} },
];

export function writtenChoices({ settings, gitHooks, pinnedVersion }: InitConfig): ReadonlyMap<string, string> {
  const values = [
    [INTEGRATIONS, settings.integrations],
    [LINT_RULES, settings.lintRules],
    [GIT_HOOKS, gitHooks],
    [PINNED_VERSION, pinnedVersion],
  ] as const;
  return new Map(
    values.flatMap(([pointer, value]) => (value === undefined ? [] : [[pointer, JSON.stringify(value)] as const])),
  );
}

const given = <Value, Given>(value: Value | undefined, toAnswer: (value: Value) => Given): Given | undefined =>
  value === undefined ? undefined : toAnswer(value);

export function withWrittenChoices(
  answers: Answers,
  { settings, gitHooks, packs }: InitConfig,
  ids: Answers['integrations'],
): Answers {
  const chosen = new Set([...answers.integrations, ...(settings.integrations ?? [])]);
  return {
    ...answers,
    integrations: ids.filter((id) => chosen.has(id)),
    ...given(settings.ciBinary, (ciBinary) => ({ ciBinary })),
    ...given(packs, (names) => ({ archgate: { packs: [...names] } })),
    ...given(settings.lintRules, (rules) => ({ oxlint: { rules: [...rules] } })),
    ...given(gitHooks, (plans) => ({ husky: { hooks: hooksIn(plans), plans } })),
  };
}
