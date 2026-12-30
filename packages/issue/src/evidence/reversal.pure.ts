import type { Moved, Reversal } from './move.types.ts';
import { weighActs } from './weigh-acts.pure.ts';

export const landingOf = ({ move, acts }: Moved) => acts.find((act) => act.move === move.id);

export function reversalOf(moved: Moved): Reversal | undefined {
  const { config, move, acts } = moved;
  const landing = landingOf(moved);
  if (landing === undefined) return undefined;
  const since = acts.slice(acts.indexOf(landing));
  const weighed = weighActs({ config, to: move.to, from: landing.at, move: move.id }, since);
  return weighed.find(({ weight }) => weight === 'overrules');
}
