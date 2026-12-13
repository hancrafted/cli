import type { ExitCode } from '@hancrafted/kernel';
import { apply } from '../apply/apply.impure.ts';
import { ghTracker } from '../apply/labels.impure.ts';
import { detect } from '../detect/detect.impure.ts';
import { conflictsInProject } from '../apply/conflicts.impure.ts';
import { checkpoint } from '../apply/rollback.impure.ts';
import { assertCanApply, assertNoConflicts, assertSafeTree, HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import type { TreeState } from '../detect/tree.types.ts';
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

function noticeLines(actions: readonly Action[], followUps: readonly string[]): string[] {
  const own = actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : []));
  return [...own, ...followUps].map((message) => `warning: ${message}`);
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function restoredOutcome(restore: () => Promise<void>): Promise<string> {
  try {
    await restore();
    return 'The project is back as it was before init. Fix the cause and run init again.';
  } catch (restoreError) {
    return (
      `Putting the project back failed too: ${messageOf(restoreError)}\n` +
      'The project may not be as it was before init; check `git status` before you run init again.'
    );
  }
}

async function applyOrRestore(actions: Action[], tree: TreeState, session: Session): Promise<string[]> {
  const { ports, cwd, io } = session;
  const restore = await checkpoint(ports, cwd, { tree, actions });
  try {
    const report = await apply(actions, ports, {
      cwd,
      tracker: ghTracker(ports),
      log: (message) => io.out(`  ${message}\n`),
    });
    return report.notices;
  } catch (error) {
    throw new Error(`${messageOf(error)}\n${await restoredOutcome(restore)}`);
  }
}

async function applyPlan(chosen: Chosen, actions: Action[], session: Session): Promise<void> {
  const { answers, tree } = chosen;
  const { io } = session;
  const notices = await applyOrRestore(actions, tree, session);
  for (const line of noticeLines(actions, notices)) io.out(`${line}\n`);
  if (answers.integrations.includes('archgate')) {
    io.out('Run `archgate plugin install` to enable the archgate Claude plugin.\n');
  }
  io.out('Done. Review the changes and commit when ready.\n');
}

interface Chosen {
  answers: Answers;
  facts: Facts;
  tree: TreeState;
}

async function proceed(args: InitRun, chosen: Chosen, session: Session): Promise<ExitCode> {
  const { ports, cwd, io, version } = session;
  const actions = planHarness(ports, chosen.answers, { cwd, facts: chosen.facts, yes: args.yes, version });
  assertNoConflicts(conflictsInProject(actions, ports.fs, cwd));
  io.out(`Planned changes${args.dryRun ? ' (dry run)' : ''}:\n${summarize(actions).join('\n')}\n`);
  if (args.dryRun) {
    io.out('Dry run — nothing was changed.\n');
    return 0;
  }
  if (!args.yes && !(await askToApply())) return 0;
  await applyPlan(chosen, actions, session);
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
    const tree = await treeState(session.ports, session.cwd);
    assertSafeTree(tree);
    const answers = await gatherAnswers(args.yes, session);
    return answers === undefined ? 0 : await proceed(args, { answers, facts, tree }, session);
  } catch (error) {
    if (error instanceof HarnessStop) {
      session.io.err(`${error.message}\n`);
      return 1;
    }
    session.io.err(`init: ${error instanceof Error ? error.message : String(error)}\n`);
    return 3;
  }
}
