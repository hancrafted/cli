import type { Hashes, ScoreResult, Today } from './score.types.ts';

const NAMES = ['set', 'reading', 'config', 'skill', 'message'] as const satisfies readonly (keyof Hashes)[];

export const hashesThatDiffer = ({ hashes }: Pick<ScoreResult, 'hashes'>, today: Hashes): readonly string[] =>
  NAMES.filter((name) => hashes[name] !== today[name]);

export const differencesFrom = (
  result: Pick<ScoreResult, 'hashes' | 'hancrafted' | 'standIn'>,
  today: Today,
): readonly string[] => [
  ...hashesThatDiffer(result, today.hashes),
  ...(result.hancrafted === today.hancrafted ? [] : ['version of hancrafted']),
  ...(result.standIn === today.standIn ? [] : ['stand-in']),
];
