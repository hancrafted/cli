import type { AbsolutePath, InterruptSignal, Outcome } from '@hancrafted/kernel';

import { apply } from '../apply/apply.impure.ts';
import { keepNotes, lockedInstalls } from '../apply/locked-specs.pure.ts';
import { lockedState } from '../apply/locked-state.impure.ts';
import { checkpoint } from '../apply/rollback.impure.ts';
import { CONFIG_FILE, withWrittenChoices } from '../config/config-choices.pure.ts';
import type { EditedConfig } from '../config/config-choices.types.ts';
import { assertOwnConfig } from '../config/config-edits.pure.ts';
import type { InitConfig } from '../config/init-config.types.ts';
import { detect } from '../detect/detect.impure.ts';
import type { Facts } from '../detect/facts.types.ts';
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
import { ofKind } from '../plan/of-kind.pure.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Action, Answers } from '../plan/plan.types.ts';
import { deselect, fullPreset } from '../plan/preset.pure.ts';
import { registry } from '../plan/registry.pure.ts';
import { summarize } from '../plan/summary.pure.ts';
import { askAnswers, askToApply } from '../prompt/ask.impure.ts';
import { learningsNotes } from '../update/learnings-note.pure.ts';
import { MANIFEST_PATH } from '../update/manifest.pure.ts';
import type { Manifest } from '../update/manifest.types.ts';
import { show } from '../update/print-report.impure.ts';
import type { Proposal } from '../update/proposal.types.ts';
import { shippedOf } from '../update/setup.impure.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import { writeAll } from '../update/write-all.impure.ts';
import type { InitArgs } from './args.types.ts';
import { closingNotes } from './closing.pure.ts';
import { commentCharConflicts } from './comment-char.pure.ts';
import { Interrupted, messageOf, undo, OUTCOME_ON_SIGNAL } from './failure.impure.ts';
import { hooksOffWarnings } from './hooks-off.impure.ts';
import { hooksPathConflicts, hooksPathNotes, huskyFolderConflicts } from './hooks-path.pure.ts';
import { judge } from './judge.impure.ts';
import { judgedInstalls } from './judged-installs.pure.ts';
import { writeManifest } from './manifest.impure.ts';
import type { Session } from './session.types.ts';
import { skippedCommands } from './skipped-commands.pure.ts';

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

async function applyOrRestore({ actions, left }: Planned, chosen: Chosen, session: Session): Promise<string[]> {
  const { ports, cwd, io } = session;
  const { tree, facts } = chosen;
  const restore = await checkpoint(ports, cwd, { tree, actions: [...actions] });
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  try {
    const report = await apply([...actions], {
      ports,
      cwd,
      defaultBranch: facts.defaultBranch,
      interrupted: () => interruptedBy !== undefined,
      log: (message) => io.out(`  ${message}\n`),
    });
    writeManifest(shippedOf(chosen, facts, session), session, { labelsCreated: report.notices.length === 0, left });
    return report.notices;
  } catch (error) {
    throw await undo(error, { signal: interruptedBy, command: 'init' }, restore);
  } finally {
    stop();
  }
}

async function applyPlan(chosen: Chosen, planned: Planned, session: Session): Promise<void> {
  const { answers } = chosen;
  const { io } = session;
  const notices = await applyOrRestore(planned, chosen, session);
  for (const message of [...notices, ...(await hooksOffWarnings(chosen, session))]) io.out(`warning: ${message}\n`);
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

function gitSettingConflicts({ answers, facts }: Chosen): string[] {
  return [
    ...hooksPathConflicts(answers, facts),
    ...huskyFolderConflicts(answers, facts.gitFolder),
    ...commentCharConflicts(answers, facts.localCommentSettings),
  ];
}

const SKIPPED =
  "skipped: a run with --keep writes with update's writer, which runs none of the plan's commands. Run each you want in the project:";

function showSkipped({ actions, proposal }: Planned, session: Session): void {
  const skipped = skippedCommands(actions, proposal);
  if (skipped.length === 0) return;
  session.io.out(`${SKIPPED}\n${skipped.map((line) => `  ${line}\n`).join('')}`);
}

async function writeKept(chosen: Chosen, planned: Planned, session: Session): Promise<void> {
  const { io } = session;
  show(session, planned.proposal, { check: false, command: 'init' });
  await writeAll(planned.proposal, session, 'init');
  showSkipped(planned, session);
  for (const note of closingNotes(chosen.answers)) io.out(`${note}\n`);
  io.out('Done. Review the changes and commit when ready.\n');
}

const confirmed = async (args: InitRun): Promise<boolean> => isHeadless(args) || (await askToApply()) === true;

function previewKept(planned: Planned, session: Session): Outcome {
  show(session, planned.proposal, { check: true, command: 'init' });
  showSkipped(planned, session);
  session.io.out('Preview — nothing was changed.\n');
  return 'succeeded';
}

function previewPlan(args: InitRun, actions: readonly Action[], session: Session): Outcome {
  const word = args.check ? 'Preview' : 'Dry run';
  session.io.out(`Planned changes (${word.toLowerCase()}):\n${summarize(actions).join('\n')}\n`);
  session.io.out(`${word} — nothing was changed.\n`);
  return 'succeeded';
}

interface Planned {
  readonly actions: readonly Action[];
  readonly proposal: Proposal;
  readonly left: Manifest['parts'];
}

async function writeOut(args: InitRun, planned: Planned & { chosen: Chosen }, session: Session): Promise<Outcome> {
  const { chosen } = planned;
  const kept = args.keep.length > 0;
  if (!kept) session.io.out(`Planned changes:\n${summarize(planned.actions).join('\n')}\n`);
  if (!(await confirmed(args))) return 'succeeded';
  await (kept ? writeKept(chosen, planned, session) : applyPlan(chosen, planned, session));
  return 'succeeded';
}

async function proceed(args: InitRun, chosen: Chosen, session: Session): Promise<Outcome> {
  const { ports, cwd, io, version } = session;
  const { answers, facts } = chosen;
  const plan = planHarness(ports, cwd, { answers, facts, version });
  const locked = lockedState(ports.fs, cwd);
  const installs = ofKind(plan, 'installDeps').flatMap(({ dev }) => dev);
  for (const note of [
    ...toolchainNotes(facts),
    ...hooksPathNotes(answers, facts.hooksPath, facts.gitFolder),
    ...keepNotes(installs, locked),
  ])
    io.out(`${note}\n`);
  const { proposal, left, conflicts } = await judge(session, { answers, keep: args.keep });
  assertNoConflicts([...gitSettingConflicts(chosen), ...conflicts]);
  if (args.keep.length === 0)
    for (const note of learningsNotes(proposal.entries, { answers, config: session.config })) io.out(`${note}\n`);
  const installing = lockedInstalls(judgedInstalls(plan, proposal.entries), locked);
  const actions = withConfigEdits(installing, proposal.config, session.config);
  const planned = { actions, proposal, left };
  if (!args.dryRun && !args.check) return writeOut(args, { ...planned, chosen }, session);
  return args.keep.length > 0 ? previewKept(planned, session) : previewPlan(args, actions, session);
}

function withConfigEdits(
  actions: readonly Action[],
  edited: EditedConfig | undefined,
  { text }: InitConfig,
): readonly Action[] {
  if (edited === undefined || text === undefined) return actions;
  const adding: Action = {
    kind: 'writeFile',
    path: CONFIG_FILE,
    contents: edited.text,
    overwrite: true,
    adds: edited.keys,
  };
  return actions.map((action) => (action.kind === 'writeFile' && action.path === CONFIG_FILE ? adding : action));
}

const NO_TERMINAL =
  'init: there is no terminal to ask the setup questions in; pass --yes to apply the full harness without questions\n';

async function ready(args: InitRun, session: Session): Promise<{ facts: Facts; tree: TreeState }> {
  const { ports, cwd } = session;
  assertOwnConfig(session.config, cwd);
  const facts = await detect(ports, cwd, session.config);
  assertCanApply(facts);
  const hasManifest = ports.fs.kindOf(`${cwd}/${MANIFEST_PATH}` as AbsolutePath, false) !== undefined;
  assertNotInitialised(MANIFEST_PATH, hasManifest && session.config.text !== undefined);
  const tree = await treeState(ports, cwd);
  if (!args.check) assertSafeTree(tree);
  return { facts, tree };
}

function outcomeOf(error: unknown, session: Session): Outcome {
  if (error instanceof UpdateStop || error instanceof HarnessStop) {
    session.io.err(`${error.message}\n`);
    return error instanceof UpdateStop ? 'invalidCall' : 'answeredNo';
  }
  session.io.err(`init: ${messageOf(error)}\n`);
  return error instanceof Interrupted ? OUTCOME_ON_SIGNAL[error.signal] : 'environmentFailed';
}

export async function runInit(args: InitRun, session: Session): Promise<Outcome> {
  if (!isHeadless(args) && !session.ports.machine.interactive) {
    session.io.err(NO_TERMINAL);
    return 'invalidCall';
  }
  try {
    const { facts, tree } = await ready(args, session);
    const chosen = await gatherAnswers(args, session);
    if (chosen === undefined) return 'succeeded';
    const ids = registry.map(({ id }) => id);
    return await proceed(args, { answers: withWrittenChoices(chosen, session.config, ids), facts, tree }, session);
  } catch (error) {
    return outcomeOf(error, session);
  }
}
