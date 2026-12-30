import type { TriageConfig } from '../config/config.types.ts';

export const asksForEvidence = ({ states }: TriageConfig): boolean =>
  Object.values(states).some((state) => state.when !== undefined);
