import { join } from 'node:path';
import type { AbsolutePath, ExitCode, InterruptSignal } from '@hancrafted/kernel';
import { checkpoint } from '../apply/rollback.impure.ts';
import { readText } from '../apply/file-access.impure.ts';
import { Stopped } from '../apply/stopped.pure.ts';
import { detect } from '../detect/detect.impure.ts';
import { HarnessStop } from '../detect/guard.pure.ts';
import { treeState } from '../detect/tree.impure.ts';
import { EXIT_ON_SIGNAL, Interrupted, messageOf, undo } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Facts } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import type { UpdateArgs } from './args.types.ts';
import { answersOf, choicesOf } from './choices.pure.ts';
import { bootstrapManifest } from './bootstrap.impure.ts';
import { digester } from './digest.pure.ts';
import { planEdits } from './edits.pure.ts';
import { inferChoices } from './infer.impure.ts';
import { pathOf } from './locator.pure.ts';
import { MANIFEST_PATH, parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import { nextManifest } from './next-manifest.pure.ts';
import { observeParts } from './observe.impure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Part } from './part.types.ts';
import { partsOf } from './parts.pure.ts';
import { reconcile } from './reconcile.pure.ts';
import type { Entry } from './reconcile.types.ts';
import { report } from './report.pure.ts';
import { retiredParts } from './retired.pure.ts';
import { actionsOf, writeEdits } from './write-edits.impure.ts';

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

const DIRTY =
  'update: the working tree has uncommitted changes. Commit or stash them first, so a failed update can put the tree back. Nothing was changed.';

const NOT_A_REPOSITORY =
  'update: this folder is not a git repository, so a failed update could not be put back. Nothing was changed.';

const REFUSED = 'update: nothing was changed. Resolve each conflict, or run update --force to take them.\n';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

interface Setup {
  readonly answers: Answers;
  readonly lines: readonly string[];
}

async function setupOf(session: Session): Promise<Setup> {
  const { ports, cwd } = session;
  const config = readText(ports.fs, at(cwd, 'harness.config.json'));
  if (config === undefined) throw new UpdateStop(2, NOT_INITIALISED);
  const choices = choicesOf(config);
  if ('problem' in choices) throw new UpdateStop(2, `update: ${choices.problem}`);
  const { settled, lines } = await inferChoices(choices.declared, session);
  return { answers: answersOf(settled), lines };
}

function shippedParts({ answers }: Setup, facts: Facts, { ports, cwd, version }: Session): Part[] {
  return partsOf(planHarness(ports, cwd, { answers, facts, version }), version);
}

interface Base {
  readonly manifest: Manifest;
  readonly lines: readonly string[];
}

const isUnionRecord = (recorded: Recorded): boolean => recorded.policy === 'union';

async function withUnionBase(manifest: Manifest, shipped: readonly Part[], session: Session): Promise<Manifest> {
  if (Object.values(manifest.parts).some(isUnionRecord)) return manifest;
  const { ports, cwd, version } = session;
  const unions = shipped.filter(({ policy, locator }) => policy === 'union' && locator.kind !== 'skill');
  const { manifest: initial } = await bootstrapManifest(unions, version, { ports, cwd });
  return { ...manifest, parts: { ...initial.parts, ...manifest.parts } };
}

async function baseOf(shipped: readonly Part[], session: Session): Promise<Base> {
  const { ports, cwd, version } = session;
  const text = readText(ports.fs, at(cwd, MANIFEST_PATH));
  if (text !== undefined) {
    try {
      const manifest = parseManifest(text, version);
      return { manifest: await withUnionBase(manifest, shipped, session), lines: [] };
    } catch (error) {
      throw new UpdateStop(2, `update: ${messageOf(error)}`);
    }
  }
  const { manifest, unknown } = await bootstrapManifest(
    shipped.filter(({ locator }) => locator.kind !== 'skill'),
    version,
    { ports, cwd },
  );
  const based = Object.keys(manifest.parts).length;
  return {
    manifest,
    lines: [
      `bootstrap: no ${MANIFEST_PATH}; read the base of ${based} part(s) from git history, ${unknown.length} have none`,
    ],
  };
}

function retiredOf(manifest: Manifest, shipped: readonly Part[]): Part[] {
  try {
    return retiredParts(manifest, shipped);
  } catch (error) {
    throw new UpdateStop(2, `update: ${messageOf(error)}`);
  }
}

function warnUnshipped(args: UpdateRun, parts: readonly Part[], session: Session): void {
  if (args.force.kind !== 'named') return;
  const shipped = new Set<string>(parts.map(({ locator }) => pathOf(locator)));
  for (const path of args.force.paths.filter((named) => !shipped.has(named))) {
    session.io.err(`update: warning: --force names ${path}, which update does not ship\n`);
  }
}

function checkKept(keep: readonly string[], parts: readonly Part[]): void {
  const keepable = new Set<string>(
    parts
      .filter(({ policy, locator }) => policy === 'tool' && locator.kind !== 'skill')
      .map(({ locator }) => pathOf(locator)),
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
  readonly notes: readonly string[];
  readonly textOf: (path: string) => string | undefined;
}

async function propose(args: UpdateRun, session: Session): Promise<Proposal> {
  const { ports, cwd, version } = session;
  const setup = await setupOf(session);
  const shipped = shippedParts(setup, await detect(ports, cwd), session);
  const { manifest, lines } = await baseOf(shipped, session);
  const parts = nestParts([...shipped, ...retiredOf(manifest, shipped)]);
  checkKept(args.keep, parts);
  warnUnshipped(args, parts, session);
  const { currents, textOf } = observeParts(parts, ports.fs, cwd);
  const digest = digester(ports.hash);
  const entries = reconcile({ parts, currents, manifest, force: args.force, keep: args.keep, digest });
  const manifestText = serializeManifest(nextManifest(entries, manifest, version));
  const manifestChanged = manifestText !== serializeManifest(manifest) || lines.length > 0;
  return { entries, manifestText, manifestChanged, notes: [...setup.lines, ...lines], textOf };
}

function summaryOf(changes: number, conflicts: number, version: string): string {
  if (changes === 0 && conflicts === 0) return `update: already at ${version}`;
  return `update: ${changes} change(s), 0 effect(s), ${conflicts} conflict(s)`;
}

function show(
  session: Session,
  { entries, manifestChanged, notes, textOf }: Proposal,
): { changes: number; conflicts: number } {
  const { io, version } = session;
  const { lines, changes, conflicts } = report(entries, textOf);
  for (const note of notes) io.out(`${note}\n`);
  for (const line of lines) io.out(`${line}\n`);
  if (manifestChanged) io.out(`record ${MANIFEST_PATH}\n`);
  const total = changes + (manifestChanged ? 1 : 0);
  io.out(`${summaryOf(total, conflicts, version)}\n`);
  return { changes: total, conflicts };
}

const SIGNAL_LANDING_MILLISECONDS = 10;

async function writeAll(proposal: Proposal, session: Session): Promise<void> {
  const { ports, cwd } = session;
  let interruptedBy: InterruptSignal | undefined;
  const stop = ports.machine.onInterrupt((signal) => {
    interruptedBy ??= signal;
  });
  const stopIfInterrupted = (): void => {
    if (interruptedBy !== undefined) throw new Stopped();
  };
  try {
    const tree = await treeState(ports, cwd);
    if (tree.kind === 'folder') throw new HarnessStop(NOT_A_REPOSITORY);
    if (!tree.clean) throw new HarnessStop(DIRTY);
    const actions = actionsOf(planEdits(proposal.entries, proposal.textOf), proposal.manifestText);
    const restore = await checkpoint(ports, cwd, { tree, actions });
    try {
      stopIfInterrupted();
      writeEdits(actions, { ports, cwd, defaultBranch: '', interrupted: () => false, log: () => undefined });
      await ports.clock.sleep(SIGNAL_LANDING_MILLISECONDS);
      stopIfInterrupted();
    } catch (error) {
      throw await undo(error, { signal: interruptedBy, command: 'update' }, restore);
    }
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
