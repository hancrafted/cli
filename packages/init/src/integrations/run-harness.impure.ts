import { apply } from '../apply/apply.impure.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import { planHarness } from './plan-harness.impure.ts';
import type { HarnessPorts, HarnessRequest } from './run-harness.types.ts';

export async function runHarness(
  ports: HarnessPorts,
  answers: Answers,
  request: HarnessRequest,
): Promise<{ actions: Action[]; notices: string[] }> {
  const { cwd, facts, version, log, tracker } = request;
  const actions = planHarness(ports, cwd, { answers, facts, version });
  const { notices } = await apply(actions, ports, { cwd, log, tracker });
  return { actions, notices };
}
