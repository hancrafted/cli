import type { AbsolutePath, ExitCode, InterruptSignal } from '@hancrafted/kernel';
import { apply } from '../apply/apply.impure.ts';
import { detect } from '../detect/detect.impure.ts';
import { checkpoint } from '../apply/rollback.impure.ts';
import {
  assertCanApply,
  assertNoConflicts,
  assertNotInitialised,
  assertSafeTree,
  HarnessStop,
} from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import type { TreeState } from '../detect/tree.types.ts';
import { optionalPacks } from '../plan/bundle.impure.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { deselect, fullPreset } from '../plan/preset.pure.ts';
import { registry } from '../plan/registry.pure.ts';
import { askAnswers, askToApply } from '../prompt/ask.impure.ts';
import { summarize } from '../plan/summary.pure.ts';
import type { Facts } from '../detect/facts.types.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import type { Proposal } from '../update/proposal.types.ts';
import type { InitArgs } from './args.types.ts';
import { EXIT_ON_SIGNAL, Interrupted, messageOf, undo } from './failure.impure.ts';
import { closingNotes } from './closing.pure.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import { MANIFEST_PATH } from '../update/manifest.pure.ts';
import { show } from '../update/update-command.impure.ts';
import { writeAll } from '../update/write-all.impure.ts';
import { judge } from './judge.impure.ts';
import { writeManifest } from './manifest.impure.ts';
import type { Session } from './session.types.ts';

type InitRun = Extract<InitArgs, { kind: 'init' }>;

const isHeadless = ({ yes, check, integrations }: InitRun): boolean => yes || check || integrations !== undefined;

function presetOf({ integrations }: InitRun): Answers {
  const preset = fullPreset();
  if (integrations === undefined) return preset;
  const unwanted = registry.map(({ id }) => id).filter((id) => !integrations.includes(id));
  return deselect(preset, unwanted);
}

async function gatherAnswers(args: InitRun, session: Session): Promise<Answers | undefined> {
  const preset = presetOf(args);
  if (isHeadless(args)) return preset;
  return askAnswers(preset, optionalPacks(session.ports.assets));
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
    writeManifest(actions, session, { labelsCreated: report.notices.length === 0 });
    return report.notices;
  } catch (error) {
    throw await undo(error, { signal: interruptedBy, command: 'init' }, restore);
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

function toolchainNotes({ existing }: Facts): string[] {
  return existing.map(({ where, what }) => `note: ${what} at ${where} stays as it is; init does not touch it`);
}

async function writeKept(chosen: Chosen, proposal: Proposal, session: Session): Promise<void> {
  const { io } = session;
  show(session, proposal, { check: false, command: 'init' });
  await writeAll(proposal, session, 'init');
  for (const note of closingNotes(chosen.answers)) io.out(`${note}\n`);
  io.out('Done. Review the changes and commit when ready.\n');
}

const confirmed = async (args: InitRun): Promise<boolean> => isHeadless(args) || (await askToApply()) === true;

function previewKept(proposal: Proposal, session: Session): ExitCode {
  show(session, proposal, { check: true, command: 'init' });
  session.io.out('Preview — nothing was changed.\n');
  return 0;
}

function previewPlan(args: InitRun, actions: readonly Action[], session: Session): ExitCode {
  const word = args.check ? 'Preview' : 'Dry run';
  session.io.out(`Planned changes (${word.toLowerCase()}):\n${summarize(actions).join('\n')}\n`);
  session.io.out(`${word} — nothing was changed.\n`);
  return 0;
}

interface Planned {
  readonly actions: readonly Action[];
  readonly proposal: Proposal;
}

async function writeOut(args: InitRun, planned: Planned & { chosen: Chosen }, session: Session): Promise<ExitCode> {
  const { chosen } = planned;
  const kept = args.keep.length > 0;
  if (!kept) session.io.out(`Planned changes:\n${summarize(planned.actions).join('\n')}\n`);
  if (!(await confirmed(args))) return 0;
  await (kept ? writeKept(chosen, planned.proposal, session) : applyPlan(chosen, [...planned.actions], session));
  return 0;
}

async function proceed(args: InitRun, chosen: Chosen, session: Session): Promise<ExitCode> {
  const { ports, cwd, io, version } = session;
  for (const note of toolchainNotes(chosen.facts)) io.out(`${note}\n`);
  const actions = planHarness(ports, cwd, { answers: chosen.answers, facts: chosen.facts, version });
  const { proposal, conflicts } = await judge(session, { answers: chosen.answers, keep: args.keep });
  assertNoConflicts(conflicts);
  if (!args.dryRun && !args.check) return writeOut(args, { actions, proposal, chosen }, session);
  return args.keep.length > 0 ? previewKept(proposal, session) : previewPlan(args, actions, session);
}

const NO_TERMINAL =
  'init: there is no terminal to ask the setup questions in; pass --yes to apply the full harness without questions\n';

async function ready(args: InitRun, session: Session): Promise<{ facts: Facts; tree: TreeState }> {
  const { ports, cwd } = session;
  const facts = await detect(ports, cwd);
  assertCanApply(facts);
  assertNotInitialised(MANIFEST_PATH, ports.fs.kindOf(`${cwd}/${MANIFEST_PATH}` as AbsolutePath, false) !== undefined);
  const tree = await treeState(ports, cwd);
  if (!args.check) assertSafeTree(tree);
  return { facts, tree };
}

function exitCodeOf(error: unknown, session: Session): ExitCode {
  if (error instanceof UpdateStop || error instanceof HarnessStop) {
    session.io.err(`${error.message}\n`);
    return error instanceof UpdateStop ? error.code : 1;
  }
  session.io.err(`init: ${messageOf(error)}\n`);
  return error instanceof Interrupted ? EXIT_ON_SIGNAL[error.signal] : 3;
}

export async function runInit(args: InitRun, session: Session): Promise<ExitCode> {
  if (!isHeadless(args) && !session.ports.machine.interactive) {
    session.io.err(NO_TERMINAL);
    return 2;
  }
  try {
    const { facts, tree } = await ready(args, session);
    const answers = await gatherAnswers(args, session);
    return answers === undefined ? 0 : await proceed(args, { answers, facts, tree }, session);
  } catch (error) {
    return exitCodeOf(error, session);
  }
}
