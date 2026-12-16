import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { CleanCodeRuleId } from '../plan/plan.types.ts';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function rulesIn(text: string | undefined): CleanCodeRuleId[] {
  if (text === undefined) return ALL_CLEAN_CODE_RULES;
  try {
    const config: unknown = JSON.parse(text);
    if (!isObject(config)) return ALL_CLEAN_CODE_RULES;
    const { rules } = config;
    if (rules === undefined) return [];
    if (!isObject(rules)) return ALL_CLEAN_CODE_RULES;
    return ALL_CLEAN_CODE_RULES.filter((rule) => Object.hasOwn(rules, rule));
  } catch {
    return ALL_CLEAN_CODE_RULES;
  }
}
