import type { ExitCode } from '@hancrafted/kernel';

import { readConfig } from '../facts/config.impure.ts';
import { readChanges } from '../facts/git-facts.impure.ts';
import { readSkippedHooks } from '../facts/skipped-hooks.impure.ts';
import { errorText } from '../lib/error-text.pure.ts';
import type { PlanName } from '../plan/plan.types.ts';
import { PLANS, planFor, skippable, stepNames } from '../plan/plans.pure.ts';
import type { ClassifiedPlan, Planned } from '../plan/plans.types.ts';
import { gateAt, printLines } from '../schedule/gate-at.impure.ts';
import type { Session } from '../schedule/schedule.types.ts';
import { verifyFromHook } from '../snapshot/hook.impure.ts';
import { readBasis, recordPass } from '../stamp/stamp.impure.ts';
import { describePlan } from './describe-plan.pure.ts';
import type { PlanRequest } from './verify-command.types.ts';

async function choose(name: PlanName, { ports, cwd }: Session): Promise<Planned & ClassifiedPlan> {
  const config = await readConfig(ports, cwd);
  const changes = await readChanges(ports, { name, cwd, baseBranch: config.baseBranch });
  return { config, ...planFor(name, config, changes) };
}

async function warnSkippedHooks({ ports, cwd, io }: Session): Promise<void> {
  for (const line of await readSkippedHooks(ports, cwd)) io.err(`warning: ${line}\n`);
}

async function execute(request: PlanRequest, session: Session): Promise<ExitCode> {
  if (request.hook !== null) return (await verifyFromHook(request.hook, request.dryRun, session)) ? 0 : 1;
  const { ports, cwd, io } = session;
  const planned = await choose(request.name, session);
  if (request.dryRun) {
    printLines(io, describePlan(planned.plan, planned.notes));
    return 0;
  }
  const { stamps } = PLANS[request.name];
  const basis = stamps ? await readBasis(ports, cwd) : undefined;
  if (!(await gateAt(session, cwd, planned))) return 1;
  if (stamps) io.out(`${await recordPass(ports, cwd, { before: basis, steps: stepNames(planned.plan) })}\n`);
  return 0;
}

async function reportingErrors(name: PlanName, { io }: Session, work: () => Promise<ExitCode>): Promise<ExitCode> {
  try {
    return await work();
  } catch (error) {
    io.err(`✖ verify ${name}: ${errorText(error)}\n`);
    return 1;
  }
}

export const runVerify = (request: PlanRequest, session: Session): Promise<ExitCode> =>
  reportingErrors(request.name, session, async () => {
    await warnSkippedHooks(session);
    return execute(request, session);
  });

export const runSkippable = (name: PlanName, session: Session): Promise<ExitCode> =>
  reportingErrors(name, session, async () => {
    session.io.out(skippable(await choose(name, session)) ? 'skip\n' : 'run\n');
    return 0;
  });
