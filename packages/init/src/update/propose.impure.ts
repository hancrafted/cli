import type { Session } from '../command/session.types.ts';
import { detect } from '../detect/detect.impure.ts';
import { keepNotes } from '../apply/locked-specs.pure.ts';
import { lockedState } from '../apply/locked-state.impure.ts';
import type { LockedState } from '../apply/locked-specs.types.ts';
import type { Facts } from '../detect/facts.types.ts';
import type { UpdateArgs } from './args.types.ts';
import { digester } from './digest.pure.ts';
import { installSpec, isDevDependency } from './devdeps.pure.ts';
import { planEdits } from './edits.pure.ts';
import { effectsOf } from './effects.pure.ts';
import { labelsDigest, labelsRecord, labelsStatus } from './labels.pure.ts';
import { LOCK_FILE, pathOf } from './locator.pure.ts';
import { MANIFEST_PATH, serializeManifest } from './manifest.pure.ts';
import { nextManifest } from './next-manifest.pure.ts';
import { observeParts } from './observe.impure.ts';
import { preparePlan } from './prepare.pure.ts';
import type { PreparePlan, PrepareState } from './prepare.types.ts';
import type { Observed } from './migrate.types.ts';
import { adoptDriveAppend, adoptUnrecordedDevDependencies } from './migrate.pure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Label } from '../plan/plan.types.ts';
import type { Digester } from './digest.types.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';
import type { JudgedSetup, Proposal } from './proposal.types.ts';
import { reshapedParts } from './reshaped.pure.ts';
import { withoutHandedOff } from './retired.pure.ts';
import { reconcileSuites } from './seed-suite.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Base } from './setup.types.ts';
import type { CommandName } from './report.types.ts';
import type { SkillInstall } from './skill-install.types.ts';
import { adoptedBase, baseOf, recordedManifest, retiredOf, setupOf, shippedOf } from './setup.impure.ts';
import { agentPath, collationOf, folderPath } from './skill-folder.pure.ts';
import { folderStates } from './skill-folders.impure.ts';
import { lockedSkills, skillInstall } from './skill-install.pure.ts';
import { skippedHookNotes } from './skipped-hooks.impure.ts';
import { UpdateStop } from './update-stop.pure.ts';

type UpdateRun = Extract<UpdateArgs, { kind: 'update' }>;

function lockNotes(command: CommandName, shipped: readonly Part[], locked: LockedState): string[] {
  if (command !== 'update') return [];
  return keepNotes(shipped.filter(isDevDependency).map(installSpec), locked);
}

const ALREADY_ADOPTED = `update: --adopt is for a repo with no ${MANIFEST_PATH}, and this one already has it. Run update without --adopt.`;

function warnUnshipped(args: UpdateRun, paths: readonly string[], session: Session): void {
  if (args.force.kind !== 'named') return;
  const shipped = new Set<string>(paths);
  for (const path of args.force.paths.filter((named) => !shipped.has(named))) {
    session.io.err(`update: warning: --force names ${path}, which update does not ship\n`);
  }
}

const skillPaths = (names: readonly string[]): string[] => [...names.map(folderPath), ...names.map(agentPath)];

function checkKept(keep: readonly string[], parts: readonly Part[], command: string): void {
  const keepable = new Set<string>(
    parts.filter(({ policy }) => policy === 'tool').map(({ locator }) => pathOf(locator)),
  );
  const unknown = keep.filter((path) => !keepable.has(path));
  if (unknown.length > 0) {
    throw new UpdateStop(2, `${command}: --keep names ${unknown.join(', ')}, which is not a tool-owned path`);
  }
}

function withBases(
  manifest: Manifest,
  bases: Readonly<Record<PartKey, Recorded>>,
  { currents, digest }: Observed,
): Manifest {
  const held = (key: string, base: Recorded): boolean => {
    const current = currents.get(key);
    return current !== undefined && 'digest' in base && digest(current) === base.digest;
  };
  const present = Object.entries(bases).filter(([key, base]) => held(key, base));
  return { ...manifest, parts: { ...Object.fromEntries(present), ...manifest.parts } };
}

function migratedManifest(
  owned: Manifest,
  bases: Readonly<Record<PartKey, Recorded>>,
  { onDisk, ...observed }: Observed & { readonly onDisk: Manifest | undefined },
): Manifest {
  const adopted = adoptUnrecordedDevDependencies(owned, onDisk, observed);
  return adoptDriveAppend(withBases(adopted, bases, observed), observed.currents, observed.digest);
}

function trackerLabels(labels: readonly Label[], manifest: Manifest, digest: Digester) {
  const wanted = labelsDigest(labels, digest);
  const status = labelsStatus(wanted, manifest.labels);
  return { labelsWanted: wanted, labelsStatus: status, record: labelsRecord(wanted, status !== 'retry') };
}

interface Planned {
  readonly parts: readonly Part[];
  readonly entries: readonly Entry[];
  readonly lockText: string | undefined;
  readonly textOf: (path: string) => string | undefined;
}

function writtenLock({ entries, lockText, textOf }: Planned): string | undefined {
  const { files } = planEdits(entries, textOf);
  return files.has(LOCK_FILE) ? files.get(LOCK_FILE) : lockText;
}

function skillPlan(args: UpdateRun, session: Session, planned: Planned): SkillInstall {
  const { ports, cwd } = session;
  const { parts, entries, lockText } = planned;
  const locked = lockedSkills(lockText, parts);
  const shippedPaths = parts.map(({ locator }) => pathOf(locator));
  warnUnshipped(args, [...shippedPaths, ...skillPaths([...locked.skills.keys()])], session);
  const observing = {
    fs: ports.fs,
    cwd,
    sha256: (data: Uint8Array) => ports.hash.sha256(data),
    collation: collationOf(ports.machine.variables),
  };
  const states = folderStates(observing, locked, lockedSkills(writtenLock(planned), parts));
  return skillInstall(entries, states, args.force);
}

interface BaseRequest {
  readonly shipped: readonly Part[];
  readonly recorded: Manifest | undefined;
  readonly command: CommandName;
}

async function recordedBase(
  args: UpdateRun,
  { shipped, recorded, command }: BaseRequest,
  session: Session,
): Promise<Base> {
  if (!args.adopt) return baseOf(shipped, recorded, session);
  if (recorded !== undefined) throw new UpdateStop(2, ALREADY_ADOPTED);
  return adoptedBase(session, command);
}

async function baseFor(
  args: UpdateRun,
  request: BaseRequest & { readonly handedOff: ReadonlySet<PartKey> },
  session: Session,
): Promise<Base & { readonly owned: Manifest }> {
  const based = await recordedBase(args, request, session);
  return { ...based, owned: withoutHandedOff(based.manifest, request.handedOff) };
}

function hooksStateOf({ check }: UpdateRun, { ports }: Session, { hooksPath, gitFolder }: Facts): PrepareState {
  return { hooksPath, folder: gitFolder, huskyOff: ports.machine.variables.HUSKY === '0', check };
}

async function hooksPlan(
  entries: readonly Entry[],
  state: PrepareState,
  { ports, cwd }: Session,
): Promise<PreparePlan> {
  const plan = preparePlan(entries, state);
  return { ...plan, notes: [...plan.notes, ...(await skippedHookNotes(ports, cwd))] };
}

async function plannedBy(session: Session, recorded: Manifest | undefined, given?: JudgedSetup) {
  const setup = given?.setup ?? (await setupOf(session, recorded));
  const facts = await detect(session.ports, session.cwd);
  const plan = shippedOf(setup, facts, session);
  const judged = given?.judged(plan);
  return {
    setup,
    facts,
    labels: plan.labels,
    handedOff: plan.handedOff,
    shipped: judged === undefined ? plan.parts : judged.parts,
    bases: judged?.bases,
    locked: lockedState(session.ports.fs, session.cwd),
  };
}

export async function propose(args: UpdateRun, session: Session, given?: JudgedSetup): Promise<Proposal> {
  const { ports, cwd, version } = session;
  const recorded = recordedManifest(session);
  const { setup, facts, labels, handedOff, shipped, bases = {}, locked } = await plannedBy(session, recorded, given);
  const command = given === undefined ? 'update' : 'init';
  const based = await baseFor(args, { shipped, recorded, command, handedOff }, session);
  const parts = nestParts([...shipped, ...retiredOf(based.owned, shipped)]);
  const { currents, textOf } = observeParts(parts, ports.fs, cwd);
  checkKept(args.keep, parts, command);
  const digest = digester(ports.hash);
  const manifest = migratedManifest(based.owned, bases, { currents, digest, onDisk: recorded });
  const reshaped = reshapedParts(parts, textOf);
  const inputs = { ...args, parts, currents, manifest, digest, rewrite: setup.rewrite, reshaped };
  const { entries, notes } = reconcileSuites(inputs, setup.answers);
  const hooks = await hooksPlan(entries, hooksStateOf(args, session, facts), session);
  const skills = skillPlan(args, session, { parts, entries, lockText: textOf(LOCK_FILE), textOf });
  const { record, ...tracker } = trackerLabels(labels, manifest, digest);
  const next = nextManifest(entries, manifest, { writer: version, labels: record });
  return {
    entries,
    effects: effectsOf({ entries, prepare: hooks.effects, skills, labelsDue: tracker.labelsStatus === 'due', locked }),
    folders: skills.conflicts,
    labels,
    ...tracker,
    manifest: next,
    manifestChanged: serializeManifest(next) !== serializeManifest(based.manifest) || based.lines.length > 0,
    notes: [...setup.lines, ...based.lines, ...notes, ...hooks.notes, ...lockNotes(command, shipped, locked)],
    textOf,
  };
}
