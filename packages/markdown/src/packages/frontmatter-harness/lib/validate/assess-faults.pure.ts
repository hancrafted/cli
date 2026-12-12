import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import { STALE_AFTER } from '../assess/freshness.pure.ts';
import type { FrontmatterFault } from './fault.types.ts';

const ASSESS_KEYS: readonly string[] = ['stale'];

const STALE = 'stale';

const REQUIRED = 'required';

export function hasStalePrompt(block: unknown): boolean {
  return isMapping(block) && typeof block[STALE] === 'string' && block[STALE] !== '';
}

export function assessBlockFaults(block: unknown, at: string): readonly FrontmatterFault[] {
  if (block === undefined) return [];
  if (!isMapping(block)) return [{ code: 'CONFIG_INVALID_VALUE', location: at }];

  const unrecognised = Object.keys(block)
    .filter((key) => !ASSESS_KEYS.includes(key))
    .map((key): FrontmatterFault => ({ code: 'CONFIG_UNRECOGNISED_KEY', location: `${at}.${key}` }));

  const written = STALE in block;
  const usable = typeof block[STALE] === 'string' && block[STALE] !== '';
  const stale = written && !usable ? [{ code: 'CONFIG_INVALID_VALUE' as const, location: `${at}.${STALE}` }] : [];

  return [...unrecognised, ...stale];
}

function enforcesStaleAfter(rule: Record<string, unknown>): boolean {
  const fields = rule.fields;
  if (!isMapping(fields)) return false;

  const constraint = fields[STALE_AFTER];
  return isMapping(constraint) && constraint.presence === REQUIRED;
}

export function unfireableAssessFaults(
  rule: Record<string, unknown>,
  at: string,
  moduleAssess: unknown,
): readonly FrontmatterFault[] {
  if (rule.frontmatter === 'forbidden') return [];

  const effective = 'assess' in rule ? rule.assess : moduleAssess;
  if (!hasStalePrompt(effective)) return [];
  if (enforcesStaleAfter(rule)) return [];

  return [{ code: 'CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', location: at }];
}
