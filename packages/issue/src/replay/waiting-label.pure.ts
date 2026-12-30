import type { TriageConfig } from '../config/config.types.ts';

export const waitingLabelOf = ({ states, waiting }: TriageConfig): string => states[waiting]?.label ?? waiting;
