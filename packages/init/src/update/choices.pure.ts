import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { CleanCodeRuleId, HuskyHook, IntegrationId } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import type { Answers, Choices, Declared, Settled } from './choices.types.ts';

const HOOKS: readonly HuskyHook[] = ['pre-commit', 'pre-push'];

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function listOf<Id extends string>(
  config: Record<string, unknown>,
  key: string,
  allowed: readonly Id[] | undefined,
): Id[] | string | undefined {
  const value = config[key];
  if (value === undefined) return undefined;
  if (!isStrings(value)) return `harness.config.json "${key}" is not a list of strings`;
  const unknown = allowed === undefined ? [] : value.filter((item) => !allowed.includes(item as Id));
  return unknown.length > 0
    ? `harness.config.json "${key}" names ${unknown.join(', ')}, which this binary does not know`
    : (value as Id[]);
}

function parsed(text: string): Record<string, unknown> | undefined {
  try {
    const config: unknown = JSON.parse(text);
    return typeof config === 'object' && config !== null && !Array.isArray(config)
      ? (config as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

export function choicesOf(configText: string): Choices {
  const config = parsed(configText);
  if (config === undefined) return { problem: 'harness.config.json is not a JSON object' };
  const integrations = listOf<IntegrationId>(
    config,
    'integrations',
    registry.map(({ id }) => id),
  );
  const packs = listOf<string>(config, 'adrPacks', undefined);
  const rules = listOf<CleanCodeRuleId>(config, 'oxlintRules', ALL_CLEAN_CODE_RULES);
  const hooks = listOf<HuskyHook>(config, 'huskyHooks', HOOKS);
  if (packs === undefined) {
    return { problem: 'harness.config.json has no "adrPacks" list; update reads the setup choices from it' };
  }
  const problem = [integrations, packs, rules, hooks].find((value) => typeof value === 'string');
  if (typeof problem === 'string') return { problem };
  return {
    declared: {
      adrPacks: packs as string[],
      ...(integrations === undefined ? {} : { integrations: integrations as IntegrationId[] }),
      ...(rules === undefined ? {} : { oxlintRules: rules as CleanCodeRuleId[] }),
      ...(hooks === undefined ? {} : { huskyHooks: hooks as HuskyHook[] }),
    },
  };
}

export const missingKeys = ({ integrations, oxlintRules, huskyHooks }: Declared): string[] =>
  Object.entries({ integrations, oxlintRules, huskyHooks }).flatMap(([key, value]) =>
    value === undefined ? [key] : [],
  );

export const answersOf = ({ integrations, adrPacks, oxlintRules, huskyHooks }: Settled): Answers => ({
  integrations,
  archgate: { packs: adrPacks },
  oxlint: { rules: oxlintRules },
  husky: { hooks: huskyHooks },
});
