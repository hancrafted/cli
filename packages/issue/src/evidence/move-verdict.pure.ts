import type { TriageConfig } from '../config/config.types.ts';
import type { Act, Decided, MoveVerdict, Weighed } from './move.types.ts';
import { weighActs } from './weigh-acts.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly acts: readonly Act[];
  readonly decided: Decided;
}

const HALF = 'triage moved it only by half';

const NOT_SHOWN = 'GitHub shows no end of the move';

function withoutAnAct({ acts, decided: { id, move } }: Given): MoveVerdict {
  if (move?.made === 'half') return { verdict: 'unknown', why: HALF };
  const isUnseen = move?.made === 'unknown' && !acts.some((act) => act.move === id);
  return isUnseen ? { verdict: 'unknown', why: NOT_SHOWN } : { verdict: 'open' };
}

const has = (weighed: readonly Weighed[], wanted: Weighed['weight']): boolean =>
  weighed.some(({ weight }) => weight === wanted);

function notOverruled(given: Given, weighed: readonly Weighed[]): MoveVerdict {
  const last = weighed.at(-1);
  if (last?.weight === 'doubts') return { verdict: 'unknown', why: last.what };
  const isConfirmed = has(weighed, 'confirms') || last?.weight === 'confirms while closed';
  const first = weighed.find(({ weight }) => weight === 'confirms' || weight === 'confirms while closed');
  return isConfirmed ? { verdict: 'confirmed', actedAt: first?.at } : withoutAnAct(given);
}

export function moveVerdict(given: Given): MoveVerdict {
  const { config, acts, decided } = given;
  const { id, to, from } = decided;
  const since = acts.filter(({ at }) => at >= from);
  const weighed = weighActs({ config, to, from, move: id }, since);
  const overruling = weighed.find(({ weight }) => weight === 'overrules');
  if (overruling !== undefined) return { verdict: 'overruled', actedAt: overruling.at };
  return notOverruled(given, weighed);
}
