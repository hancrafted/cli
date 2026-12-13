import type { Ports } from '@hancrafted/kernel';
import { apply } from '../apply/apply.impure.ts';
import type { ApplyOptions, ApplyPorts } from '../apply/session.types.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import { type PlanTarget, planHarness } from './plan-harness.impure.ts';

export type HarnessPorts = ApplyPorts & Pick<Ports, 'assets'>;

export type HarnessRequest = PlanTarget & Pick<ApplyOptions, 'dryRun' | 'log' | 'tracker'>;

export async function runHarness(
  ports: HarnessPorts,
  answers: Answers,
  request: HarnessRequest,
): Promise<{ actions: Action[]; notices: string[] }> {
  const { dryRun, log, tracker, ...target } = request;
  const actions = planHarness(ports, answers, target);
  const { notices } = await apply(actions, ports, { cwd: target.cwd, dryRun, log, tracker });
  return { actions, notices };
}
