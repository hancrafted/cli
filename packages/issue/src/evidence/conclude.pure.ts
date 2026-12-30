import type { Concluded, Facts, Unmet } from './conclude.types.ts';

const CONDITIONS: readonly (readonly [(facts: Facts) => boolean, Unmet])[] = [
  [({ check }) => check !== 'none', 'there is no check'],
  [({ check }) => check !== 'unusable', 'the check is not usable'],
  [({ gone }) => gone !== 'unusable', 'the script that looks whether the thing is gone is not usable'],
  [({ bug }) => bug, 'the ticket is not a bug'],
  [({ wanted }) => wanted, 'no document and no line of the ticket says the wanted behaviour'],
  [({ contradiction }) => !contradiction, 'the wanted behaviour contradicts a decision'],
  [({ easyToRevert }) => easyToRevert, 'the change is not easy to revert'],
  [({ security }) => !security, 'the ticket or the proposal says security'],
];

export function conclude(facts: Facts): Concluded {
  if (facts.check === 'solved') return { conclusion: 'solved', unmet: [] };
  if (facts.gone === 'gone') return { conclusion: 'gone', unmet: [] };
  const unmet = CONDITIONS.filter(([holds]) => !holds(facts)).map(([, name]) => name);
  return { conclusion: unmet.length === 0 ? 'ready' : 'otherwise', unmet };
}
