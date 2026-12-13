import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { Action, PlanInput } from '../plan/plan.types.ts';
import { buildPlan } from './build-plan.pure.ts';
import { loadBundle } from './bundle.impure.ts';

type PlanRequest = Omit<PlanInput, 'bundle'>;

export function planHarness(ports: Pick<Ports, 'assets' | 'fs'>, cwd: AbsolutePath, request: PlanRequest): Action[] {
  const bundle = loadBundle(ports, cwd, request.answers.archgate?.packs ?? []);
  return buildPlan({ ...request, bundle });
}
