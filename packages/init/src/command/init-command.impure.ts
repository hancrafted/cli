import type { ExitCode, InterruptSignal } from '@hancrafted/kernel';
import { apply } from '../apply/apply.impure.ts';
import { detect } from '../detect/detect.impure.ts';
import { conflictsInProject } from '../apply/conflicts.impure.ts';
import { checkpoint } from '../apply/rollback.impure.ts';
import { assertCanApply, assertNoConflicts, assertSafeTree, HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import type { TreeState } from '../detect/tree.types.ts';
import { optionalPacks } from '../plan/bundle.impure.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { fullPreset } from '../plan/preset.pure.ts';
import { askAnswers, askToApply } from '../prompt/ask.impure.ts';
import { summarize } from '../plan/summary.pure.ts';
import type { Facts } from '../detect/facts.types.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import type { InitArgs } from './args.types.ts';
import { closingNotes } from './closing.pure.ts';
import { writeManifest } from './manifest.impure.ts';
import type { Session } from './session.types.ts';

type InitRun = Extract<InitArgs, { kind: 'init' }>;

async function gatherAnswers(yes: boolean, session: Session): Promise<Answers | undefined> {
  const preset = fullPreset();
  if (yes) return preset;
  return askAnswers(preset, optionalPacks(session.ports.assets));
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const RESTORED = 'The project is back as it was before init.';

async function restoreFailure(restore: () => Promise<void>): Promise<string | undefined> {
  try {
    await restore();
    return undefined;
  } catch (restoreError) {
    return (
      `Putting the project back failed too: ${messageOf(restoreError)}\n` +
      'The project may not be as it was before init; check `git status` before you run init again.'
    );
  }
}

const EXIT_ON_SIGNAL: Readonly<Record<InterruptSignal, ExitCode>> = { SIGINT: 130, SIGTERM: 143 };

class Interrupted extends Error {
  readonly signal: InterruptSignal;

  constructor(signal: InterruptSignal, restoreFailed: string | undefined) {
    super(
      restoreFailed === undefined ? `stopped by ${signal}. ${RESTORED}` : `stopped by ${signal}.\n${restoreFailed}`,
    );
    this.signal = signal;
  }
}

async function undo(error: unknown, signal: InterruptSignal | undefined, restore: () => Promise<void>): Promise<Error> {
  const restoreFailed = await restoreFailure(restore);
  if (signal !== undefined) return new Interrupted(signal, restoreFailed);
  return new Error(`${messageOf(error)}\n${restoreFailed ?? `${RESTORED} Fix the cause and run init again.`}`);
}

async function applyOrRestore(actions: Action[], chosen: Chosen, session: Session): Promise<string[]> {
  const { ports, cwd, io } = session;
  const { tree, facts } = chosen;
  const restore = await checkpoint(ports, cwd, { tree, actions });
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  try {
    const report = await apply(actions, {
      ports,
      cwd,
      defaultBranch: facts.defaultBranch,
      interrupted: () => interruptedBy !== undefined,
      log: (message) => io.out(`  ${message}\n`),
    });
    writeManifest(actions, session);
    return report.notices;
  } catch (error) {
    throw await undo(error, interruptedBy, restore);
  } finally {
    stop();
  }
}

async function applyPlan(chosen: Chosen, actions: Action[], session: Session): Promise<void> {
  const { answers } = chosen;
  const { io } = session;
  const notices = await applyOrRestore(actions, chosen, session);
  for (const message of notices) io.out(`warning: ${message}\n`);
  for (const note of closingNotes(answers)) io.out(`${note}\n`);
  io.out('Done. Review the changes and commit when ready.\n');
}

interface Chosen {
  answers: Answers;
  facts: Facts;
  tree: TreeState;
}

async function proceed(args: InitRun, chosen: Chosen, session: Session): Promise<ExitCode> {
  const { ports, cwd, io, version } = session;
  const actions = planHarness(ports, cwd, { answers: chosen.answers, facts: chosen.facts, version });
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
    session.io.err(`init: ${messageOf(error)}\n`);
    return error instanceof Interrupted ? EXIT_ON_SIGNAL[error.signal] : 3;
  }
}
