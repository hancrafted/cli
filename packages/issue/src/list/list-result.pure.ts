import type { TriageConfig } from '../config/config.types.ts';

export const rulesOf = ({ fields }: TriageConfig): Readonly<Record<string, readonly string[]>> =>
  Object.fromEntries(
    Object.entries(fields)
      .map(([name, { rules = [] }]) => [name, rules] as const)
      .filter(([, rules]) => rules.length > 0),
  );
