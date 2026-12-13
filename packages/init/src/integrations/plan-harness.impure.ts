import type { Ports } from '@hancrafted/kernel';
import type { Action, Answers, Target } from '../plan/plan.types.ts';
import { buildPlan } from './build-plan.pure.ts';
import { loadBundle } from './bundle.impure.ts';

export type PlanTarget = Omit<Target, 'bundle'>;

export function planHarness(ports: Pick<Ports, 'assets'>, answers: Answers, target: PlanTarget): Action[] {
  const bundle = loadBundle(ports.assets, answers.archgate?.packs ?? []);
  return buildPlan(answers, { ...target, bundle });
}
