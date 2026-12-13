import type { Ports } from '@hancrafted/kernel';
import type { Action, Answers } from '../plan/plan.types.ts';
import { buildPlan } from './build-plan.pure.ts';
import { loadBundle } from './bundle.impure.ts';
import type { PlanTarget } from './plan-harness.types.ts';

export function planHarness(ports: Pick<Ports, 'assets' | 'fs'>, answers: Answers, target: PlanTarget): Action[] {
  const bundle = loadBundle(ports, target.cwd, answers.archgate?.packs ?? []);
  return buildPlan(answers, { ...target, bundle });
}
