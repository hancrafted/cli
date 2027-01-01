import type { ExitCode, Io } from '@hancrafted/kernel';
import { runArchgate } from '../check/archgate.impure.ts';
import { readCatalog } from '../catalog/catalog.impure.ts';
import { describePacks } from '../catalog/describe-packs.pure.ts';
import { badPackMessages, selectPacks } from '../catalog/manifest.pure.ts';
import { desire } from '../sync/desire.pure.ts';
import { applyChange } from '../sync/apply.impure.ts';
import { observe } from '../sync/observe.impure.ts';
import { planSync } from '../sync/plan.pure.ts';
import { choiceRecord } from '../sync/pack-choice.pure.ts';
import { readProjectConfig } from '../sync/project-packs.impure.ts';
import { placeOf, ROOT_MARKERS } from '../sync/project-root.impure.ts';
import { packsWithoutChoice, refusalsOf } from '../sync/refusal.pure.ts';
import {
  describeApplied,
  describeConflict,
  describeDrift,
  describeRecorded,
  describeUnreadable,
  describeUnrecorded,
} from '../sync/report.pure.ts';
import type { ChoiceRecord, Conflict, Desired } from '../sync/sync.types.ts';
import type { Pack } from '../catalog/catalog.types.ts';
import type { AdrArgs } from './args.types.ts';
import type { Session } from './session.types.ts';

type SyncArgs = Extract<AdrArgs, { kind: 'sync' }>;
type RunnableArgs = Exclude<AdrArgs, { kind: 'usage' | 'help' }>;

function listPacks({ ports, io }: Session): ExitCode {
  io.out(`${describePacks(readCatalog(ports.assets)).join('\n')}\n`);
  return 0;
}

function reportDrift(drift: readonly string[], selected: string, io: Io): ExitCode {
  if (drift.length === 0) {
    io.out(`adr sync --check: .archgate matches the packs (${selected})\n`);
    return 0;
  }
  for (const line of drift) io.err(`${line}\n`);
  io.err(`adr sync --check: ${drift.length} difference(s) from the packs (${selected}); run 'hancrafted adr sync'\n`);
  return 1;
}

function reportConflicts(conflicts: readonly Conflict[], command: string, io: Io): ExitCode {
  for (const conflict of conflicts) io.err(`${describeConflict(conflict)}\n`);
  io.err(`${command}: ${conflicts.length} path(s) in the way; nothing was changed\n`);
  return 1;
}

function reportSync(applied: readonly string[], selected: string, io: Io): ExitCode {
  for (const line of applied) io.out(`${line}\n`);
  io.out(
    applied.length === 0
      ? `adr sync: already in sync (${selected})\n`
      : `adr sync: ${applied.length} change(s) (${selected})\n`,
  );
  return 0;
}

function refuse(messages: readonly string[], io: Io): ExitCode {
  for (const message of messages) io.err(`adr: ${message}\n`);
  return 2;
}

const insideProject = (cwd: string, root: string): string =>
  `${cwd} is inside the project at ${root}; run it there, or create ${cwd}/.archgate to make this folder a project of its own`;

function outsideProject(cwd: string): string {
  const [git, archgate, config] = ROOT_MARKERS;
  return `${cwd} is not a project: it has no ${git}, ${archgate} or ${config}. Run adr sync from the root of a project checkout, or run 'hancrafted init' to set one up. Nothing was changed.`;
}

interface Chosen {
  readonly desired: Desired;
  readonly selected: string;
  readonly records: readonly ChoiceRecord[];
  readonly withoutChoice: readonly Pack[];
}

function applyChosen(args: SyncArgs, chosen: Chosen, { ports, cwd, io }: Session): ExitCode {
  const { desired, selected, records, withoutChoice } = chosen;
  const observed = observe(ports.fs, cwd, desired);
  const refusals = refusalsOf(observed, desired, withoutChoice);
  if (refusals.length > 0) return refuse(refusals, io);
  const { changes, conflicts } = planSync(desired, observed);
  if (conflicts.length > 0) return reportConflicts(conflicts, args.check ? 'adr sync --check' : 'adr sync', io);
  if (args.check) return reportDrift([...changes.map(describeDrift), ...records.map(describeUnrecorded)], selected, io);
  for (const change of changes) applyChange(ports.fs, cwd, change);
  for (const { path, text } of records) applyChange(ports.fs, cwd, { kind: 'write', path, text, why: 'differs' });
  return reportSync([...changes.map(describeApplied), ...records.map(describeRecorded)], selected, io);
}

function sync(args: SyncArgs, session: Session): ExitCode {
  const { ports, cwd, io } = session;
  const config = readProjectConfig(ports.fs, cwd);
  if (config.kind === 'unreadable') return refuse([describeUnreadable(config.input)], io);
  const catalog = readCatalog(ports.assets);
  const selection = selectPacks(catalog.manifest, [...(config.packs ?? []), ...args.packs]);
  if (selection.kind === 'unknown') return refuse(badPackMessages(catalog.manifest, selection), io);
  const record = choiceRecord(config, args.packs);
  const chosen: Chosen = {
    desired: desire(catalog, selection.packs),
    selected: selection.packs.map((pack) => pack.id).join(', '),
    records: record === undefined ? [] : [record],
    withoutChoice: packsWithoutChoice(config, catalog.manifest.packs, selection.packs),
  };
  return applyChosen(args, chosen, session);
}

function runInProject(
  args: Exclude<RunnableArgs, { kind: 'packs-list' }>,
  session: Session,
): Promise<ExitCode> | ExitCode {
  const { ports, cwd, io } = session;
  const place = placeOf(ports.fs, cwd);
  if (place.kind === 'inside') return refuse([insideProject(cwd, place.root)], io);
  if (args.kind === 'check') return runArchgate(args, session);
  return place.kind === 'none' ? refuse([outsideProject(cwd)], io) : sync(args, session);
}

export async function runAdr(args: RunnableArgs, session: Session): Promise<ExitCode> {
  try {
    return args.kind === 'packs-list' ? listPacks(session) : await runInProject(args, session);
  } catch (error) {
    session.io.err(`adr: ${error instanceof Error ? error.message : String(error)}\n`);
    return 3;
  }
}
