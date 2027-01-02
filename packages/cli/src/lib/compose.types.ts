import type { CallConfig } from './project-config.types.ts';

export interface CallSettings extends Partial<Omit<CallConfig, 'exitCodes' | 'refusal'>> {
  readonly mayStamp?: boolean;
  readonly say?: (line: string) => void;
}
