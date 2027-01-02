import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import { isMapping } from '../yaml/yaml-mapping.pure.ts';
import { repeatedRuleId } from './key-faults.pure.ts';

export function duplicateIdFaults(rules: readonly unknown[], at: ConfigKey): readonly KeyFault[] {
  const claimed = new Set<string>();
  return rules.flatMap((rule, index) => {
    if (!isMapping(rule) || typeof rule.ruleId !== 'string') return [];
    const { ruleId } = rule;
    const isRepeated = claimed.has(ruleId);
    claimed.add(ruleId);
    return isRepeated ? [repeatedRuleId([...at, index, 'ruleId'], ruleId)] : [];
  });
}
