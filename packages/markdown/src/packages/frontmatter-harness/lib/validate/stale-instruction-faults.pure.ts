import type { ConfigKey } from '@hancrafted/kernel';

import { invalidValue, keyFault, seenAt } from '../../../foundation/lib/config/key-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import { STALE_AFTER } from '../assess/freshness.pure.ts';
import type { FrontmatterFault } from './fault.types.ts';

const KEY = 'staleInstruction';

const REQUIRED = 'required';

const isSentence = (value: unknown): boolean => typeof value === 'string' && value !== '';

export function moduleInstructionFaults(section: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  if (!(KEY in section) || isSentence(section[KEY])) return [];
  return [invalidValue([...at, KEY], 'must be a sentence for the agent; remove the key to say nothing')];
}

export function ruleInstructionFaults(rule: Record<string, unknown>, at: ConfigKey): readonly FrontmatterFault[] {
  if (!(KEY in rule) || typeof rule[KEY] === 'string') return [];
  return [invalidValue([...at, KEY], 'must be a sentence for the agent, or "" to say nothing for this rule')];
}

function requiresStaleAfter(rule: Record<string, unknown>): boolean {
  const fields = rule.fields;
  if (!isMapping(fields)) return false;

  const constraint = fields[STALE_AFTER];
  return isMapping(constraint) && constraint.presence === REQUIRED;
}

export function unusedInstructionFaults(
  rule: Record<string, unknown>,
  at: ConfigKey,
  moduleInstruction: unknown,
): readonly FrontmatterFault[] {
  if (rule.frontmatter === 'forbidden') return [];

  const effective = KEY in rule ? rule[KEY] : moduleInstruction;
  if (!isSentence(effective) || requiresStaleAfter(rule)) return [];

  const wayOut = `has a ${KEY} that no file can trigger; require the field ${STALE_AFTER}, or set ${KEY}: "" here`;
  return [seenAt(KEY, keyFault('CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', at, wayOut))];
}
