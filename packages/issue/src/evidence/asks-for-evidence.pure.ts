import type { Conclusion, Transition, TriageConfig } from '../config/config.types.ts';

const fromWaiting = ({ states, waiting }: TriageConfig): readonly Transition[] => states[waiting]?.transitions ?? [];

export const asksForEvidence = (config: TriageConfig): boolean =>
  fromWaiting(config).some(({ guard }) => guard !== undefined);

export const stateGuardedBy = (config: TriageConfig, conclusion: Conclusion): string | undefined =>
  fromWaiting(config).find(({ guard }) => guard === conclusion)?.to;
