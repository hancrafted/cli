import type { Ports } from '@hancrafted/kernel';
import type { ApplyOptions, ApplyPorts } from '../apply/session.types.ts';
import type { PlanTarget } from './plan-harness.types.ts';

export type HarnessPorts = ApplyPorts & Pick<Ports, 'assets'>;

export type HarnessRequest = PlanTarget & Pick<ApplyOptions, 'dryRun' | 'log' | 'tracker'>;
