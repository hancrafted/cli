import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { CleanCodeRuleId, HuskyHook, IntegrationId } from '../plan/plan.types.ts';
import { ciBinaryOf } from '../plan/ci-binary.pure.ts';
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

const problemOf = (binary: ReturnType<typeof ciBinaryOf>): string | undefined =>
  'problem' in binary ? binary.problem : undefined;

const stepOf = (config: Record<string, unknown>) => ({
  integrations: listOf<IntegrationId>(
    config,
    'integrations',
    registry.map(({ id }) => id),
  ),
  packs: listOf<string>(config, 'adrPacks', undefined),
  rules: listOf<CleanCodeRuleId>(config, 'oxlintRules', ALL_CLEAN_CODE_RULES),
  hooks: listOf<HuskyHook>(config, 'huskyHooks', HOOKS),
  binary: ciBinaryOf(config.ciBinary),
});

type Read = ReturnType<typeof stepOf>;

function declaredOf({ integrations, packs, rules, hooks, binary }: Read): Declared {
  return {
    adrPacks: packs as string[],
    ...(integrations === undefined ? {} : { integrations: integrations as IntegrationId[] }),
    ...(rules === undefined ? {} : { oxlintRules: rules as CleanCodeRuleId[] }),
    ...(hooks === undefined ? {} : { huskyHooks: hooks as HuskyHook[] }),
    ...('ciBinary' in binary ? { ciBinary: binary.ciBinary } : {}),
  };
}

export function choicesOf(configText: string): Choices {
  const config = parsed(configText);
  if (config === undefined) return { problem: 'harness.config.json is not a JSON object' };
  const read = stepOf(config);
  if (read.packs === undefined) {
    return { problem: 'harness.config.json has no "adrPacks" list; update reads the setup choices from it' };
  }
  const { integrations, packs, rules, hooks, binary } = read;
  const problem = [integrations, packs, rules, hooks, problemOf(binary)].find((value) => typeof value === 'string');
  return typeof problem === 'string' ? { problem } : { declared: declaredOf(read) };
}

export const missingKeys = ({ integrations, oxlintRules, huskyHooks }: Declared): string[] =>
  Object.entries({ integrations, oxlintRules, huskyHooks }).flatMap(([key, value]) =>
    value === undefined ? [key] : [],
  );

export const answersOf = ({ integrations, adrPacks, oxlintRules, huskyHooks, ciBinary }: Settled): Answers => ({
  integrations,
  ...(ciBinary === undefined ? {} : { ciBinary }),
  archgate: { packs: adrPacks },
  oxlint: { rules: oxlintRules },
  husky: { hooks: huskyHooks },
});
