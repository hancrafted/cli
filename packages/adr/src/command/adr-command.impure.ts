import type { Io, Outcome } from '@hancrafted/kernel';

import { readCatalog } from '../catalog/catalog.impure.ts';
import type { Catalog, Pack } from '../catalog/catalog.types.ts';
import { describePacks } from '../catalog/describe-packs.pure.ts';
import { badPackMessages, selectPacks } from '../catalog/manifest.pure.ts';
import { runArchgate } from '../check/archgate.impure.ts';
import { applyChange } from '../sync/apply.impure.ts';
import { deletionsIn } from '../sync/deletion.pure.ts';
import { desire } from '../sync/desire.pure.ts';
import { InvalidCall } from '../sync/invalid-call.pure.ts';
import { lintNotes } from '../sync/lint-rules.pure.ts';
import { observe } from '../sync/observe.impure.ts';
import { choiceRecord } from '../sync/pack-choice.pure.ts';
import { planSync } from '../sync/plan.pure.ts';
import { readProjectConfig } from '../sync/project-packs.impure.ts';
import { placeOf, ROOT_MARKERS } from '../sync/project-root.impure.ts';
import { absolute } from '../sync/read-input.impure.ts';
import { openChoiceOf, refusalsOf } from '../sync/refusal.pure.ts';
import {
  describeApplied,
  describeConflict,
  describeDrift,
  describeRecorded,
  describeUnreadable,
  describeUnrecorded,
} from '../sync/report.pure.ts';
import type { ChoiceRecord, Conflict, Desired, OpenChoice } from '../sync/sync.types.ts';
import type { AdrArgs } from './args.types.ts';
import type { Session } from './session.types.ts';

type SyncArgs = Extract<AdrArgs, { kind: 'sync' }>;
type RunnableArgs = Exclude<AdrArgs, { kind: 'usage' | 'help' }>;

function listPacks({ ports, io }: Session): Outcome {
  io.out(`${describePacks(readCatalog(ports.assets)).join('\n')}\n`);
  return 'succeeded';
}

function reportDrift(drift: readonly string[], selected: string, io: Io): Outcome {
  if (drift.length === 0) {
    io.out(`adr sync --check: .archgate matches the packs (${selected})\n`);
    return 'succeeded';
  }
  for (const line of drift) io.err(`${line}\n`);
  io.err(`adr sync --check: ${drift.length} difference(s) from the packs (${selected}); run 'hancrafted adr sync'\n`);
  return 'answeredNo';
}

function reportConflicts(conflicts: readonly Conflict[], command: string, io: Io): Outcome {
  for (const conflict of conflicts) io.err(`${describeConflict(conflict)}\n`);
  io.err(`${command}: ${conflicts.length} path(s) in the way; nothing was changed\n`);
  return 'answeredNo';
}

function reportSync(count: number, selected: string, io: Io): Outcome {
  io.out(count === 0 ? `adr sync: already in sync (${selected})\n` : `adr sync: ${count} change(s) (${selected})\n`);
  return 'succeeded';
}

function refuse(messages: readonly string[], io: Io): Outcome {
  for (const message of messages) io.err(`adr: ${message}\n`);
  return 'invalidCall';
}

const insideProject = (cwd: string, root: string): string =>
  `${cwd} is inside the project at ${root}; run it there, or create ${cwd}/.archgate to make this folder a project of its own`;

function outsideProject(cwd: string): string {
  const [git, archgate, config] = ROOT_MARKERS;
  return `${cwd} is not a project: it has no ${git}, ${archgate} or ${config}. Run adr sync from the root of a project checkout, or run 'hancrafted init' to set one up. Nothing was changed.`;
}

interface Chosen {
  readonly catalog: Catalog;
  readonly desired: Desired;
  readonly selected: string;
  readonly records: readonly ChoiceRecord[];
  readonly choice: OpenChoice;
}

function applyChosen(args: SyncArgs, chosen: Chosen, { ports, cwd, io }: Session): Outcome {
  const { catalog, desired, selected, records, choice } = chosen;
  const observed = observe(ports.fs, cwd, desired);
  const refusals = refusalsOf(observed, desired, choice);
  if (refusals.length > 0) return refuse(refusals, io);
  const { changes, conflicts } = planSync(desired, observed);
  if (conflicts.length > 0) return reportConflicts(conflicts, args.check ? 'adr sync --check' : 'adr sync', io);
  const deletionOf = deletionsIn(catalog, observed, ports.hash);
  if (args.check) {
    const drift = changes.map((change) => describeDrift(change, deletionOf));
    return reportDrift([...drift, ...records.map(describeUnrecorded)], selected, io);
  }
  for (const change of changes) {
    applyChange(ports.fs, cwd, change);
    io.out(`${describeApplied(change, deletionOf)}\n`);
  }
  for (const record of records) {
    applyChange(ports.fs, cwd, { kind: 'write', path: record.path, text: record.text, why: 'differs' });
    io.out(`${describeRecorded(record)}\n`);
  }
  return reportSync(changes.length + records.length, selected, io);
}

function noteLint(packs: readonly Pack[], { ports, cwd, io }: Session): void {
  const textOf = (path: string): string | undefined => {
    const read = ports.fs.read(absolute(cwd, path));
    if (read.kind === 'failed') return '';
    return read.kind === 'text' ? read.text : undefined;
  };
  for (const line of lintNotes(packs, textOf)) io.out(`${line}\n`);
}

function sync(args: SyncArgs, session: Session): Outcome {
  const { ports, cwd, io } = session;
  const config = readProjectConfig(ports.fs, cwd);
  if (config.kind === 'unreadable') return refuse([describeUnreadable(config.input)], io);
  const catalog = readCatalog(ports.assets);
  const selection = selectPacks(catalog.manifest, [...(config.packs ?? []), ...args.packs]);
  if (selection.kind === 'unknown') return refuse(badPackMessages(catalog.manifest, selection), io);
  const record = choiceRecord(config, args.packs);
  const chosen: Chosen = {
    catalog,
    desired: desire(catalog, selection.packs),
    selected: selection.packs.map((pack) => pack.id).join(', '),
    records: record === undefined ? [] : [record],
    choice: openChoiceOf(config, catalog.manifest.packs, selection.packs),
  };
  const outcome = applyChosen(args, chosen, session);
  if (outcome !== 'invalidCall') noteLint(selection.packs, session);
  return outcome;
}

function runInProject(
  args: Exclude<RunnableArgs, { kind: 'packs-list' }>,
  session: Session,
): Promise<Outcome> | Outcome {
  const { ports, cwd, io } = session;
  const place = placeOf(ports.fs, cwd);
  if (place.kind === 'inside') return refuse([insideProject(cwd, place.root)], io);
  if (args.kind === 'check') return runArchgate(args, session);
  return place.kind === 'none' ? refuse([outsideProject(cwd)], io) : sync(args, session);
}

export async function runAdr(args: RunnableArgs, session: Session): Promise<Outcome> {
  try {
    return args.kind === 'packs-list' ? listPacks(session) : await runInProject(args, session);
  } catch (error) {
    session.io.err(`adr: ${error instanceof Error ? error.message : String(error)}\n`);
    return error instanceof InvalidCall ? 'invalidCall' : 'environmentFailed';
  }
}
