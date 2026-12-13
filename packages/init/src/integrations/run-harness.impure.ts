import { apply } from '../apply/apply.impure.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import { planHarness } from './plan-harness.impure.ts';
import type { HarnessPorts, HarnessRequest } from './run-harness.types.ts';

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
