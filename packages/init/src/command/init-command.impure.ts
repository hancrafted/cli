import type { ExitCode } from '@hancrafted/kernel';
import { apply } from '../apply/apply.impure.ts';
import { ghTracker } from '../apply/labels.impure.ts';
import { detect } from '../detect/detect.impure.ts';
import { assertCanApply, HarnessStop } from '../detect/guard.pure.ts';
import { optionalPacks } from '../integrations/bundle.impure.ts';
import { planHarness } from '../integrations/plan-harness.impure.ts';
import { fullPreset } from '../integrations/preset.pure.ts';
import { askAnswers, askToApply } from '../prompt/ask.impure.ts';
import { summarize } from '../plan/summary.pure.ts';
import type { Facts } from '../plan/facts.types.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import type { InitArgs } from './args.types.ts';
import type { Session } from './session.types.ts';

type InitRun = Extract<InitArgs, { kind: 'init' }>;

async function gatherAnswers(yes: boolean, session: Session): Promise<Answers | undefined> {
  const preset = fullPreset();
  if (yes) return preset;
  return askAnswers(preset, optionalPacks(session.ports.assets));
}

function notices(actions: readonly Action[], followUps: readonly string[]): string[] {
  const own = actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : []));
  return [...own, ...followUps].map((message) => `warning: ${message}`);
}

async function applyPlan(answers: Answers, actions: Action[], session: Session): Promise<void> {
  const { ports, cwd, io } = session;
  const report = await apply(actions, ports, {
    cwd,
    tracker: ghTracker(ports),
    log: (message) => io.out(`  ${message}\n`),
  });
  for (const line of notices(actions, report.notices)) io.out(`${line}\n`);
  if (answers.integrations.includes('archgate')) {
    io.out('Run `archgate plugin install` to enable the archgate Claude plugin.\n');
  }
  io.out('Done. Review the changes and commit when ready.\n');
}

interface Chosen {
  answers: Answers;
  facts: Facts;
}

async function proceed(args: InitRun, { answers, facts }: Chosen, session: Session): Promise<ExitCode> {
  const { ports, cwd, io, version } = session;
  const actions = planHarness(ports, answers, { cwd, facts, yes: args.yes, version });
  io.out(`Planned changes${args.dryRun ? ' (dry run)' : ''}:\n${summarize(actions).join('\n')}\n`);
  if (args.dryRun) {
    io.out('Dry run — nothing was changed.\n');
    return 0;
  }
  if (!args.yes && !(await askToApply())) return 0;
  await applyPlan(answers, actions, session);
  return 0;
}

const NO_TERMINAL =
  'init: there is no terminal to ask the setup questions in; pass --yes to apply the full harness without questions\n';

export async function runInit(args: InitRun, session: Session): Promise<ExitCode> {
  if (!args.yes && !session.ports.machine.interactive) {
    session.io.err(NO_TERMINAL);
    return 2;
  }
  try {
    const facts = await detect(session.ports, session.cwd);
    assertCanApply(facts);
    const answers = await gatherAnswers(args.yes, session);
    return answers === undefined ? 0 : await proceed(args, { answers, facts }, session);
  } catch (error) {
    if (error instanceof HarnessStop) {
      session.io.err(`${error.message}\n`);
      return 1;
    }
    session.io.err(`init: ${error instanceof Error ? error.message : String(error)}\n`);
    return 3;
  }
}
