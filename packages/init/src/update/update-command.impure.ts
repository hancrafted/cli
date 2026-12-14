import { join } from 'node:path';
import type { AbsolutePath, ExitCode, InterruptSignal } from '@hancrafted/kernel';
import { checkpoint } from '../apply/rollback.impure.ts';
import { readText } from '../apply/file-access.impure.ts';
import { detect } from '../detect/detect.impure.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import { EXIT_ON_SIGNAL, Interrupted, messageOf, undo } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Answers } from '../plan/plan.types.ts';
import type { UpdateArgs } from './args.types.ts';
import { choicesOf } from './choices.pure.ts';
import { digester } from './digest.pure.ts';
import { planEdits } from './edits.pure.ts';
import { pathOf } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import { nextManifest } from './next-manifest.pure.ts';
import { observeParts } from './observe.impure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Part } from './part.types.ts';
import { partsOf } from './parts.pure.ts';
import { reconcile } from './reconcile.pure.ts';
import type { Entry } from './reconcile.types.ts';
import { report } from './report.pure.ts';
import { retiredParts } from './retired.pure.ts';
import { actionsOf, MANIFEST_PATH, writeEdits } from './write-edits.impure.ts';

type UpdateRun = Extract<UpdateArgs, { kind: 'update' }>;

class UpdateStop extends Error {
  readonly code: ExitCode;

  constructor(code: ExitCode, message: string) {
    super(message);
    this.code = code;
  }
}

const NOT_INITIALISED =
  'update: harness.config.json is missing, so this is not a repo made by hancrafted init. Run `hancrafted init` first.';

const NO_MANIFEST =
  'update: .hancrafted/manifest.json is missing, so update cannot tell what an older hancrafted wrote. ' +
  'Reading that from git history is coming; until then this repo cannot be updated.';

const DIRTY =
  'update: the working tree has uncommitted changes. Commit or stash them first, so a failed update can put the tree back. Nothing was changed.';

const NOT_A_REPOSITORY =
  'update: this folder is not a git repository, so a failed update could not be put back. Nothing was changed.';

const REFUSED = 'update: nothing was changed. Resolve each conflict, or run update --force to take them.\n';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

interface State {
  readonly answers: Answers;
  readonly manifest: Manifest;
}

function stateOf({ ports, cwd, version }: Session): State {
  const config = readText(ports.fs, at(cwd, 'harness.config.json'));
  if (config === undefined) throw new UpdateStop(2, NOT_INITIALISED);
  const choices = choicesOf(config);
  if ('problem' in choices) throw new UpdateStop(2, `update: ${choices.problem}`);
  const text = readText(ports.fs, at(cwd, MANIFEST_PATH));
  if (text === undefined) throw new UpdateStop(2, NO_MANIFEST);
  try {
    return { answers: choices.answers, manifest: parseManifest(text, version) };
  } catch (error) {
    throw new UpdateStop(2, `update: ${messageOf(error)}`);
  }
}

async function partsOfPlan({ answers, manifest }: State, { ports, cwd, version }: Session): Promise<Part[]> {
  const facts = await detect(ports, cwd);
  const actions = planHarness(ports, cwd, { answers, facts: { ...facts, existing: [] }, version });
  const shipped = partsOf(actions, version);
  return nestParts([...shipped, ...retiredParts(manifest, shipped)]);
}

function checkKept(keep: readonly string[], parts: readonly Part[]): void {
  const keepable = new Set<string>(
    parts.filter(({ policy }) => policy === 'tool').map(({ locator }) => pathOf(locator)),
  );
  const unknown = keep.filter((path) => !keepable.has(path));
  if (unknown.length > 0) {
    throw new UpdateStop(2, `update: --keep names ${unknown.join(', ')}, which is not a tool-owned path`);
  }
}

interface Proposal {
  readonly entries: Entry[];
  readonly manifestText: string;
  readonly manifestChanged: boolean;
  readonly textOf: (path: string) => string | undefined;
}

async function propose(args: UpdateRun, session: Session): Promise<Proposal> {
  const { ports, cwd, version } = session;
  const state = stateOf(session);
  const all = await partsOfPlan(state, session);
  const parts = all.filter(({ locator }) => locator.kind !== 'skill');
  checkKept(args.keep, parts);
  const { currents, textOf } = observeParts(parts, ports.fs, cwd);
  const digest = digester(ports.hash);
  const entries = reconcile({ parts, currents, manifest: state.manifest, force: args.force, keep: args.keep, digest });
  const manifestText = serializeManifest(nextManifest(entries, state.manifest, version));
  return { entries, manifestText, manifestChanged: manifestText !== serializeManifest(state.manifest), textOf };
}

function summaryOf(changes: number, conflicts: number, version: string): string {
  if (changes === 0 && conflicts === 0) return `update: already at ${version}`;
  return `update: ${changes} change(s), 0 effect(s), ${conflicts} conflict(s)`;
}

function show(session: Session, { entries, manifestChanged }: Proposal): { changes: number; conflicts: number } {
  const { io, version } = session;
  const { lines, changes, conflicts } = report(entries);
  for (const line of lines) io.out(`${line}\n`);
  if (manifestChanged) io.out(`record ${MANIFEST_PATH}\n`);
  const total = changes + (manifestChanged ? 1 : 0);
  io.out(`${summaryOf(total, conflicts, version)}\n`);
  return { changes: total, conflicts };
}

async function writeAll(proposal: Proposal, session: Session): Promise<void> {
  const { ports, cwd } = session;
  const tree = await treeState(ports, cwd);
  if (tree.kind === 'folder') throw new HarnessStop(NOT_A_REPOSITORY);
  if (!tree.clean) throw new HarnessStop(DIRTY);
  const actions = actionsOf(planEdits(proposal.entries, proposal.textOf), proposal.manifestText);
  const restore = await checkpoint(ports, cwd, { tree, actions });
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  const interrupted = (): boolean => interruptedBy !== undefined;
  try {
    writeEdits(actions, { ports, cwd, defaultBranch: '', interrupted, log: () => undefined });
  } catch (error) {
    throw await undo(error, { signal: interruptedBy, command: 'update' }, restore);
  } finally {
    stop();
  }
}

async function update(args: UpdateRun, session: Session): Promise<ExitCode> {
  const proposal = await propose(args, session);
  const { changes, conflicts } = show(session, proposal);
  if (args.check) return changes > 0 || conflicts > 0 ? 1 : 0;
  if (conflicts > 0) {
    session.io.err(REFUSED);
    return 1;
  }
  if (changes > 0) await writeAll(proposal, session);
  return 0;
}

export async function runUpdate(args: UpdateRun, session: Session): Promise<ExitCode> {
  try {
    return await update(args, session);
  } catch (error) {
    if (error instanceof UpdateStop) {
      session.io.err(`${error.message}\n`);
      return error.code;
    }
    if (error instanceof HarnessStop) {
      session.io.err(`${error.message}\n`);
      return 1;
    }
    session.io.err(`update: ${messageOf(error)}\n`);
    return error instanceof Interrupted ? EXIT_ON_SIGNAL[error.signal] : 3;
  }
}
