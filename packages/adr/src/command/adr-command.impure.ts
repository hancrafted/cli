import type { ExitCode, Io } from '@hancrafted/kernel';
import { runArchgate } from '../check/archgate.impure.ts';
import { readCatalog } from '../catalog/catalog.impure.ts';
import { describePacks } from '../catalog/describe-packs.pure.ts';
import { selectPacks } from '../catalog/manifest.pure.ts';
import { desire } from '../sync/desire.pure.ts';
import { applyChange } from '../sync/apply.impure.ts';
import { observe } from '../sync/observe.impure.ts';
import { planSync } from '../sync/plan.pure.ts';
import { configuredPacks } from '../sync/project-packs.impure.ts';
import { describeApplied, describeConflict, describeDrift } from '../sync/report.pure.ts';
import type { Change, Conflict } from '../sync/sync.types.ts';
import type { AdrArgs } from './args.types.ts';
import type { Session } from './session.types.ts';

type SyncArgs = Extract<AdrArgs, { kind: 'sync' }>;
type RunnableArgs = Exclude<AdrArgs, { kind: 'usage' }>;

function listPacks({ ports, io }: Session): ExitCode {
  io.out(`${describePacks(readCatalog(ports.assets)).join('\n')}\n`);
  return 0;
}

function reportDrift(changes: readonly Change[], selected: string, io: Io): ExitCode {
  if (changes.length === 0) {
    io.out(`adr sync --check: .archgate matches the packs (${selected})\n`);
    return 0;
  }
  for (const change of changes) io.err(`${describeDrift(change)}\n`);
  io.err(`adr sync --check: ${changes.length} difference(s) from the packs (${selected}); run 'hancrafted adr sync'\n`);
  return 1;
}

function reportConflicts(conflicts: readonly Conflict[], command: string, io: Io): ExitCode {
  for (const conflict of conflicts) io.err(`${describeConflict(conflict)}\n`);
  io.err(`${command}: ${conflicts.length} path(s) in the way; nothing was changed\n`);
  return 1;
}

function reportSync(changes: readonly Change[], selected: string, io: Io): ExitCode {
  for (const change of changes) io.out(`${describeApplied(change)}\n`);
  io.out(
    changes.length === 0
      ? `adr sync: already in sync (${selected})\n`
      : `adr sync: ${changes.length} change(s) (${selected})\n`,
  );
  return 0;
}

function sync(args: SyncArgs, { ports, cwd, io }: Session): ExitCode {
  const catalog = readCatalog(ports.assets);
  const selection = selectPacks(catalog.manifest, [...configuredPacks(ports.fs, cwd), ...args.packs]);
  if (selection.kind === 'unknown') {
    io.err(`adr: unknown optional pack ${selection.ids.map((id) => `'${id}'`).join(', ')}\n`);
    return 2;
  }
  const desired = desire(catalog, selection.packs);
  const { changes, conflicts } = planSync(desired, observe(ports.fs, cwd, desired));
  const selected = selection.packs.map((pack) => pack.id).join(', ');
  if (conflicts.length > 0) return reportConflicts(conflicts, args.check ? 'adr sync --check' : 'adr sync', io);
  if (args.check) return reportDrift(changes, selected, io);
  for (const change of changes) applyChange(ports.fs, cwd, change);
  return reportSync(changes, selected, io);
}

export async function runAdr(args: RunnableArgs, session: Session): Promise<ExitCode> {
  try {
    if (args.kind === 'check') return await runArchgate(args.base, session);
    return args.kind === 'packs-list' ? listPacks(session) : sync(args, session);
  } catch (error) {
    session.io.err(`adr: ${error instanceof Error ? error.message : String(error)}\n`);
    return 3;
  }
}
