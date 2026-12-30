import type { MachineNames } from '@hancrafted/kernel';
import { withoutNames } from '../text/without-names.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Offered } from './move.types.ts';

const FREE_TEXTS: readonly string[] = 'script output covers none quote source path reason reasons why'.split(' ');

interface Texts {
  readonly proposal: Proposal;
  readonly offered?: Offered;
}

export function publicTexts(texts: Texts, names: MachineNames): Texts {
  const clean = (key: string, value: unknown): unknown => {
    if (!FREE_TEXTS.includes(key)) return value;
    if (Array.isArray(value)) return value.map((each) => withoutNames(String(each), names));
    return typeof value === 'string' ? withoutNames(value, names) : value;
  };
  return JSON.parse(JSON.stringify(texts, clean)) as Texts;
}

export const scriptsOf = (offered: Offered | undefined): readonly (string | undefined)[] => {
  if (offered === undefined) return [];
  const { check, gone } = offered.finding.evidence;
  return ['script' in check ? check.script : undefined, gone?.script];
};
