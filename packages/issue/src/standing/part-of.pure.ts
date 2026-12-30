import type { BarConfig, PartConfig } from '../config/config.types.ts';
import type { Facts, PartSeen } from './standing.types.ts';

export const NOTHING_SEEN: PartSeen = { verdicts: [], settled: [] };

export const partOf = ({ config }: Pick<Facts, 'config'>, part: string): PartConfig =>
  config.parts[part] ?? { step: 1 };

export const barOf = (facts: Pick<Facts, 'config'>, part: string): BarConfig => partOf(facts, part).bar ?? {};

export const sinceOf = (facts: Pick<Facts, 'config'>, part: string): string => partOf(facts, part).since ?? '';

export const seenOf = ({ seen }: Pick<Facts, 'seen'>, part: string): PartSeen => seen[part] ?? NOTHING_SEEN;
