import type { BarConfig, PartConfig } from '../config/config.types.ts';
import type { PartFacts, PartSeen } from './standing.types.ts';

export const NOTHING_SEEN: PartSeen = { verdicts: [], settled: [] };

export const partOf = ({ config }: Pick<PartFacts, 'config'>, part: string): PartConfig =>
  config.parts[part] ?? { step: 1 };

export const barOf = (facts: Pick<PartFacts, 'config'>, part: string): BarConfig => partOf(facts, part).bar ?? {};

export const sinceOf = (facts: Pick<PartFacts, 'config'>, part: string): string => partOf(facts, part).since ?? '';

export const seenOf = ({ seen }: Pick<PartFacts, 'seen'>, part: string): PartSeen => seen[part] ?? NOTHING_SEEN;
