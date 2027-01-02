import type { NamedPlaces } from '@hancrafted/kernel';

export interface CallOptions {
  readonly argv: readonly string[];
  readonly named: NamedPlaces;
  readonly problem?: string;
}
