import { keepNotes } from '../apply/locked-specs.pure.ts';
import type { LockedState } from '../apply/locked-specs.types.ts';
import { lockedState } from '../apply/locked-state.impure.ts';
import type { Session } from '../command/session.types.ts';
import { writtenChoices } from '../config/config-choices.pure.ts';
import { editedConfig } from '../config/config-edits.pure.ts';
import type { InitConfig } from '../config/init-config.types.ts';
import { detect } from '../detect/detect.impure.ts';
import type { Facts } from '../detect/facts.types.ts';
import type { Label } from '../plan/plan.types.ts';
import type { UpdateRun } from './args.types.ts';
import { installSpec, isDevDependency } from './devdeps.pure.ts';
import { digester } from './digest.pure.ts';
import type { Digester } from './digest.types.ts';
import { configEditsIn, planEdits } from './edits.pure.ts';
import { effectsOf } from './effects.pure.ts';
import { labelsDigest, labelsRecord, labelsStatus } from './labels.pure.ts';
import { learningsNotes } from './learnings-note.pure.ts';
import { codeRuleNotes } from './lint-notes.impure.ts';
import { LOCK_FILE, pathOf } from './locator.pure.ts';
import { MANIFEST_PATH, serializeManifest } from './manifest.pure.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import { nextManifest } from './next-manifest.pure.ts';
import { observeParts } from './observe.impure.ts';
import { nestParts } from './overlap.pure.ts';
import { withOwnEdits } from './own-edits.pure.ts';
import type { Part, PartKey } from './part.types.ts';
import { preparePlan } from './prepare.pure.ts';
import type { PreparePlan, PrepareState } from './prepare.types.ts';
import type { JudgedSetup, Proposal } from './proposal.types.ts';
import type { Entry, Reconciling } from './reconcile.types.ts';
import type { CommandName } from './report.types.ts';
import { reshapedParts } from './reshaped.pure.ts';
import { withoutHandedOff } from './retired.pure.ts';
import { reconcileSuites } from './seed-suite.pure.ts';
import { adoptedBase, recordedBase, recordedManifest, retiredOf, setupOf, shippedOf } from './setup.impure.ts';
import type { Base, Setup, ShippedPlan } from './setup.types.ts';
import { agentPath, folderPath } from './skill-folder.pure.ts';
import { folderStates } from './skill-folders.impure.ts';
import { lockedSkills, lockVersionProblem, skillInstall } from './skill-install.pure.ts';
import type { SkillInstall } from './skill-install.types.ts';
import { skippedHookNotes } from './skipped-hooks.impure.ts';
import { UpdateStop } from './update-stop.pure.ts';

interface Noted extends Pick<Planned, 'command' | 'entries' | 'textOf'> {
  readonly setup: Setup;
  readonly shipped: readonly Part[];
  readonly locked: LockedState;
}

function lastingNotes(
  { command, setup, shipped, locked, ...seen }: Noted,
  { ports: { assets }, config }: Session,
): string[] {
  const kept = command === 'update' ? keepNotes(shipped.filter(isDevDependency).map(installSpec), locked) : [];
  const { answers } = setup;
  return [
    ...kept,
    ...learningsNotes(seen.entries, { answers, config }),
    ...codeRuleNotes({ command, answers, assets }, seen),
  ];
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
    throw new UpdateStop(`${command}: --keep names ${unknown.join(', ')}, which is not a tool-owned path`);
  }
}

function withBases(
  manifest: Manifest,
  bases: Readonly<Record<PartKey, Recorded>>,
  { currents, digest }: Pick<Reconciling, 'currents' | 'digest'>,
): Manifest {
  const held = (key: string, base: Recorded): boolean => {
    const current = currents.get(key);
    return current !== undefined && 'digest' in base && digest(current) === base.digest;
  };
  const present = Object.entries(bases).filter(([key, base]) => held(key, base));
  return { ...manifest, parts: { ...Object.fromEntries(present), ...manifest.parts } };
}

function trackerLabels(labels: readonly Label[], manifest: Manifest, digest: Digester) {
  const wanted = labelsDigest(labels, digest);
  const status = labelsStatus(wanted, manifest.labels);
  return { labelsWanted: wanted, labelsStatus: status, record: labelsRecord(wanted, status !== 'retry') };
}

interface Planned {
  readonly command: CommandName;
  readonly parts: readonly Part[];
  readonly entries: readonly Entry[];
  readonly lockText: string | undefined;
  readonly textOf: (path: string) => string | undefined;
}

function writtenLock({ entries, lockText, textOf }: Planned): string | undefined {
  const { files } = planEdits(entries, textOf);
  return files.has(LOCK_FILE) ? files.get(LOCK_FILE) : lockText;
}

function refuseOtherLock({ command, parts, lockText }: Planned): void {
  if (command !== 'update' || !parts.some(({ locator }) => locator.kind === 'skill')) return;
  const problem = lockVersionProblem(lockText);
  if (problem !== undefined) throw new UpdateStop(`update: ${problem}`);
}

function skillPlan(args: UpdateRun, session: Session, planned: Planned): SkillInstall {
  const { ports, cwd } = session;
  const { parts, entries, lockText } = planned;
  refuseOtherLock(planned);
  const locked = lockedSkills(lockText, parts);
  const shippedPaths = parts.map(({ locator }) => pathOf(locator));
  warnUnshipped(args, [...shippedPaths, ...skillPaths([...locked.keys()])], session);
  const observing = {
    fs: ports.fs,
    cwd,
    sha256: (data: Uint8Array) => ports.hash.sha256(data),
  };
  const states = folderStates(observing, locked, lockedSkills(writtenLock(planned), parts));
  return skillInstall(entries, states, args.force);
}

function baseFor(
  args: UpdateRun,
  { recorded, command }: { readonly recorded: Manifest | undefined; readonly command: CommandName },
  session: Session,
): Base {
  if (!args.adopt) return recordedBase(recorded);
  if (recorded !== undefined) throw new UpdateStop(ALREADY_ADOPTED);
  return adoptedBase(session, command);
}

function ownedBase(
  args: UpdateRun,
  { handedOff, ...project }: Parameters<typeof baseFor>[1] & { readonly handedOff: ShippedPlan['handedOff'] },
  session: Session,
): { readonly based: Base; readonly owned: Manifest } {
  const based = baseFor(args, project, session);
  return { based, owned: withoutHandedOff(based.manifest, handedOff) };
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

function withoutEmptyChoices(parts: readonly Part[], config: InitConfig): Part[] {
  const written = writtenChoices(config);
  return parts.filter(
    ({ locator, shipped }) =>
      config.text === undefined ||
      locator.kind !== 'yaml' ||
      written.has(locator.pointer) ||
      !('text' in shipped && shipped.text === '{}'),
  );
}

const setupForUpdate = async (session: Session): Promise<JudgedSetup> => ({
  setup: await setupOf(session),
  edits: [],
  judged: ({ parts }) => ({ parts, bases: {} }),
});

async function plannedBy(session: Session, given?: JudgedSetup) {
  const { setup, edits, judged } = given ?? (await setupForUpdate(session));
  const facts = await detect(session.ports, session.cwd, session.config);
  const planned = shippedOf(setup, facts, session);
  const plan = { ...planned, parts: withoutEmptyChoices(planned.parts, session.config) };
  const { parts: shipped, bases } = judged(plan);
  const command: CommandName = given === undefined ? 'update' : 'init';
  const locked = lockedState(session.ports.fs, session.cwd);
  return { command, setup, facts, labels: plan.labels, handedOff: plan.handedOff, shipped, bases, edits, locked };
}

function readProject(
  parts: readonly Part[],
  { owned, bases }: { readonly owned: Manifest; readonly bases: Readonly<Record<PartKey, Recorded>> },
  { ports, cwd, config }: Session,
) {
  const digest = digester(ports.hash);
  const { currents, textOf } = observeParts(parts, ports.fs, { cwd, choices: writtenChoices(config) });
  const manifest = withBases(owned, bases, { currents, digest });
  return { textOf, parts, currents, manifest, digest, reshaped: reshapedParts(parts, textOf) };
}

export async function propose(args: UpdateRun, session: Session, given?: JudgedSetup): Promise<Proposal> {
  const { version } = session;
  const recorded = given === undefined ? recordedManifest(session) : undefined;
  const { command, setup, facts, labels, handedOff, shipped, bases, edits, locked } = await plannedBy(session, given);
  const { based, owned } = ownedBase(args, { recorded, command, handedOff }, session);
  const parts = nestParts([...shipped, ...retiredOf(owned, shipped)]);
  checkKept(args.keep, parts, command);
  const { textOf, ...read } = readProject(parts, { owned, bases }, session);
  const { manifest, digest } = read;
  const { entries, notes } = reconcileSuites({ ...args, ...read }, setup.answers);
  const hooks = await hooksPlan(entries, hooksStateOf(args, session, facts), session);
  const skills = skillPlan(args, session, { command, parts, entries, lockText: textOf(LOCK_FILE), textOf });
  const lasting = lastingNotes({ command, setup, shipped, locked, entries, textOf }, session);
  const { record, ...tracker } = trackerLabels(labels, manifest, digest);
  const edited = editedConfig(session.config, [...configEditsIn(entries), ...edits]);
  const next = nextManifest(withOwnEdits(entries, edited, digest), manifest, { writer: version, labels: record });
  return {
    entries,
    effects: effectsOf({ entries, prepare: hooks.effects, skills, labelsDue: tracker.labelsStatus === 'due', locked }),
    folders: skills.conflicts,
    labels,
    ...tracker,
    manifest: next,
    manifestChanged: serializeManifest(next) !== serializeManifest(based.manifest) || based.lines.length > 0,
    notes: [...setup.lines, ...based.lines, ...notes, ...hooks.notes, ...lasting],
    textOf,
    config: edited,
  };
}
