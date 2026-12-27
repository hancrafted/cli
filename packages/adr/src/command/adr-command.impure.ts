import type { ExitCode, Io } from '@hancrafted/kernel';
import { runArchgate } from '../check/archgate.impure.ts';
import { readCatalog } from '../catalog/catalog.impure.ts';
import { describePacks } from '../catalog/describe-packs.pure.ts';
import type { Catalog } from '../catalog/catalog.types.ts';
import { PACK_CATALOG } from '../catalog/pack-sources.pure.ts';
import { badPackMessages, selectPacks } from '../catalog/manifest.pure.ts';
import { desire } from '../sync/desire.pure.ts';
import { applyChange } from '../sync/apply.impure.ts';
import { absolute, observe } from '../sync/observe.impure.ts';
import { planSync } from '../sync/plan.pure.ts';
import { choiceRecord } from '../sync/pack-choice.pure.ts';
import { readProjectConfig } from '../sync/project-packs.impure.ts';
import { placeOf, ROOT_MARKERS } from '../sync/project-root.impure.ts';
import {
  describeApplied,
  describeConflict,
  describeDrift,
  describeRecorded,
  describeUnrecorded,
} from '../sync/report.pure.ts';
import type { ChoiceRecord, Conflict, Desired } from '../sync/sync.types.ts';
import type { AdrArgs } from './args.types.ts';
import type { Session } from './session.types.ts';

type SyncArgs = Extract<AdrArgs, { kind: 'sync' }>;
type RunnableArgs = Exclude<AdrArgs, { kind: 'usage' | 'help' }>;

function catalogFor({ ports, cwd }: Session): Catalog {
  return readCatalog(ports.assets, { unreleased: ports.fs.kindOf(absolute(cwd, PACK_CATALOG), false) === 'file' });
}

function listPacks(session: Session): ExitCode {
  session.io.out(`${describePacks(catalogFor(session)).join('\n')}\n`);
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

function refusesOutsideProject({ ports, cwd, io }: Session): boolean {
  const place = placeOf(ports.fs, cwd);
  if (place.kind === 'root') return false;
  const [git, archgate, config] = ROOT_MARKERS;
  io.err(
    place.kind === 'inside'
      ? `adr: ${cwd} is inside the project at ${place.root}; run it there, or create ${cwd}/.archgate to make this folder a project of its own\n`
      : `adr: ${cwd} is not a project: it has no ${git}, ${archgate} or ${config}. Run adr sync from the root of a project checkout, or run 'hancrafted init' to set one up. Nothing was changed.\n`,
  );
  return true;
}

interface Chosen {
  readonly desired: Desired;
  readonly selected: string;
  readonly record: ChoiceRecord | undefined;
}

function applyChosen(args: SyncArgs, { desired, selected, record }: Chosen, { ports, cwd, io }: Session): ExitCode {
  const { changes, conflicts } = planSync(desired, observe(ports.fs, cwd, desired));
  if (conflicts.length > 0) return reportConflicts(conflicts, args.check ? 'adr sync --check' : 'adr sync', io);
  const records = record === undefined ? [] : [record];
  if (args.check) return reportDrift([...changes.map(describeDrift), ...records.map(describeUnrecorded)], selected, io);
  for (const change of changes) applyChange(ports.fs, cwd, change);
  for (const { path, text } of records) applyChange(ports.fs, cwd, { kind: 'write', path, text, why: 'differs' });
  return reportSync([...changes.map(describeApplied), ...records.map(describeRecorded)], selected, io);
}

function sync(args: SyncArgs, session: Session): ExitCode {
  const { ports, cwd, io } = session;
  if (refusesOutsideProject(session)) return 2;
  const catalog = catalogFor(session);
  const config = readProjectConfig(ports.fs, cwd);
  const selection = selectPacks(catalog.manifest, [...config.packs, ...args.packs]);
  if (selection.kind === 'unknown') {
    for (const message of badPackMessages(catalog.manifest, selection)) io.err(`adr: ${message}\n`);
    return 2;
  }
  const selected = selection.packs.map((pack) => pack.id).join(', ');
  const desired = desire(catalog, selection.packs);
  return applyChosen(args, { desired, selected, record: choiceRecord(config, args.packs) }, session);
}

export async function runAdr(args: RunnableArgs, session: Session): Promise<ExitCode> {
  try {
    if (args.kind === 'check') return await runArchgate(args, session);
    return args.kind === 'packs-list' ? listPacks(session) : sync(args, session);
  } catch (error) {
    session.io.err(`adr: ${error instanceof Error ? error.message : String(error)}\n`);
    return 3;
  }
}
