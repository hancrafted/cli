import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { ApplyOptions, ApplyPorts } from '../apply/session.types.ts';
import type { Facts } from '../plan/facts.types.ts';

export type HarnessPorts = ApplyPorts & Pick<Ports, 'assets'>;

export interface HarnessRequest extends Pick<ApplyOptions, 'log' | 'tracker'> {
  cwd: AbsolutePath;
  facts: Facts;
  version: string;
}
