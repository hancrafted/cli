import type { Hash } from '@hancrafted/kernel';
import type { FieldConfig, PartConfig } from '../config/config.types.ts';

export interface ScoreSeed {
  readonly hash: Hash;
  readonly fields: Readonly<Record<string, FieldConfig>>;
  readonly skill: string;
  readonly at?: string;
  readonly model?: string;
  readonly right?: boolean;
  readonly effort?: string;
  readonly set?: string | undefined;
}

export interface EarnedSeed extends Omit<ScoreSeed, 'right'> {
  readonly parts: Readonly<Record<string, PartConfig>>;
}
