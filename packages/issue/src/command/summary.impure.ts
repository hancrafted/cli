import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
import { asksForEvidence } from '../evidence/asks-for-evidence.pure.ts';
import { readyWithoutEnd, ticketsToLookAt } from '../evidence/every-fifth.pure.ts';
import type { Records } from '../record/decision.types.ts';
import { newestRuns } from '../record/newest-runs.pure.ts';
import { ticketSummary } from '../record/summary.pure.ts';
import type { NewestRun } from '../record/summary.types.ts';
import { readSkillActs } from '../ticket/skill-acts.impure.ts';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { SummaryArgs } from './args.types.ts';
import { runJudged } from './run-judged.pure.ts';
import type { IssuePorts, Tracked } from './issue-command.types.ts';
import { skillsSent } from '../evidence/skills-text.impure.ts';
import { basisOf } from '../record/basis.pure.ts';
import type { Version } from '../record/verdict.types.ts';
import { versionOf } from '../record/version.pure.ts';
import { onThisMachine } from '../standing/on-this-machine.impure.ts';
import { judgeParts } from '../standing/standings.impure.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import { reasonOf } from './reason-of.pure.ts';
import { printable } from './printable.pure.ts';
import { summaryJson, summaryText } from './summary-report.pure.ts';

interface Given extends Tracked {
  readonly args: SummaryArgs;
  readonly config: TriageConfig;
  readonly io: Io;
  readonly ports: IssuePorts;
  readonly cwd: AbsolutePath;
}

interface Read {
  readonly ticket?: Ticket;
  readonly events?: readonly TicketEvent[];
  readonly skill?: SkillActs;
}

async function readTicket({ args, config, tracker, io }: Given, reader: TicketReader, { ticket: id }: NewestRun) {
  if (args.offline) return {};
  try {
    const ticket = await tracker.read(id);
    const skill = await readSkillActs({ comments: ticket.comments, mayWrite: (author) => tracker.mayWrite(author) });
    return { ticket, skill, events: asksForEvidence(config) ? await reader.events(id) : [] } satisfies Read;
  } catch (error) {
    io.err(`issue summary: ticket ${printable(id)}: ${printable(reasonOf(error))}\n`);
    return {};
  }
}

function versionNow({ args, config, ports }: Given, records: Records): Version {
  const run = runJudged(args, records.decisions.at(-1));
  const skill = skillsSent(ports.assets, config);
  return versionOf(basisOf({ ...run, hash: ports.hash, config, skill }, undefined));
}

export async function summary(given: Given): Promise<ExitCode> {
  const { args, config, store, io, ports, cwd } = given;
  const records = store.read();
  const since = args.since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(args.since);
  const reader = given.readerNow();
  const version = versionNow(given, records);
  const { standings, settled, brokenEntries } = await judgeParts({
    config,
    records,
    version,
    withProgress: true,
    alsoSettle: readyWithoutEnd(config, records),
    ...(args.offline ? {} : { reader }),
    ...onThisMachine({ ports, config, cwd }),
  });
  const marked = ticketsToLookAt(config, records, settled);
  const tickets = [];
  for (const run of newestRuns(records, since)) {
    const read = await readTicket(given, reader, run);
    tickets.push(ticketSummary({ config, records, run, lookAt: marked.has(run.ticket), ...read }));
  }
  const unreadable = [...records.unreadable, ...brokenEntries];
  const isEvidenceSent = asksForEvidence(config);
  const report = { tickets, unreadable, offline: args.offline, version, standings, isEvidenceSent };
  io.out(args.json ? summaryJson(report) : summaryText(report));
  return 0;
}
