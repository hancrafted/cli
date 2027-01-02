import type { ConfigKey } from '@hancrafted/kernel';

import type { ConfigFaultCode, KeyFault } from '../../../response-contract/lib/config-fault.types.ts';

export function keyFault<TCode extends string = ConfigFaultCode>(
  code: TCode,
  key: ConfigKey,
  wayOut: string,
): KeyFault<TCode> {
  return { code, key, wayOut };
}

export const seenAt = <TCode extends string>(part: string, fault: KeyFault<TCode>): KeyFault<TCode> => ({
  ...fault,
  foundAt: [...fault.key, part],
});

export const invalidValue = (key: ConfigKey, wayOut: string): KeyFault => keyFault('CONFIG_INVALID_VALUE', key, wayOut);

export const noMap = (key: ConfigKey): KeyFault => invalidValue(key, 'must be a map of keys');

export const noList = (key: ConfigKey): KeyFault => invalidValue(key, 'must be a list');

export const noneOf = (key: ConfigKey, options: object): KeyFault =>
  invalidValue(key, `must be one of ${Object.keys(options).join(', ')}`);

export const noRuleId = (key: ConfigKey): KeyFault => invalidValue(key, 'must name the rule, such as docs-pages');

export const ruleWithoutIntent = (key: ConfigKey): KeyFault =>
  seenAt(
    'intent',
    keyFault('CONFIG_MISSING_RULE_INTENT', key, 'needs an intent, one sentence that says why the rule exists'),
  );

export const noRules = (key: ConfigKey): KeyFault =>
  keyFault('CONFIG_EMPTY_RULE_LIST', key, 'must hold at least one rule');

export const repeatedRuleId = (key: ConfigKey, ruleId: string): KeyFault =>
  keyFault('CONFIG_DUPLICATE_RULE_ID', key, `"${ruleId}" names an earlier rule too; give this rule its own name`);

export function unrecognisedKeys(
  written: Readonly<Record<string, unknown>>,
  known: object,
  at: ConfigKey,
): readonly KeyFault[] {
  const wayOut = `is no key; known here: ${Object.keys(known).toSorted().join(', ')}`;
  return Object.keys(written)
    .filter((key) => !Object.hasOwn(known, key))
    .map((key) => keyFault('CONFIG_UNRECOGNISED_KEY', [...at, key], wayOut));
}
