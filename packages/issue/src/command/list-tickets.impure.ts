import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { asksForEvidence } from '../evidence/asks-for-evidence.pure.ts';
import { notWaitingInFile } from '../list/left-out.pure.ts';
import { csvText, jsonListText, tableText } from '../list/list-text.pure.ts';
import type { Listed, Printed } from '../list/list.types.ts';
import { rowsOf } from '../list/rows.pure.ts';
import { dataFolder } from '../record/data-folder.pure.ts';
import { projectOf } from '../record/project.pure.ts';
import { agentRunOf, leftIn } from '../score/agent-run.pure.ts';
import { columnsOf, DEFAULT_MODEL, readingText, rulesOf, ticketHashesOf } from '../score/basis-of-result.pure.ts';
import { writeResult } from '../score/files.impure.ts';
import { FAILURES_IN_A_ROW, runCases } from '../score/run.impure.ts';
import type { Triable } from '../score/run.types.ts';
import type { AgentRun, LeftOut, ScoreResult } from '../score/score.types.ts';
import { fileTicketSource } from '../ticket/file-source.impure.ts';
import type { FileEntry } from '../ticket/ticket-file.types.ts';
import { headCommit } from '../triage/commit.impure.ts';
import { fieldsText, messageWithoutTicket } from '../triage/message.pure.ts';
import { withoutCommentsOfTriage } from '../triage/reading.pure.ts';
import { skillText } from '../triage/run-triage.impure.ts';
import { runTriage } from '../triage/run-triage.impure.ts';
import type { TriageRun } from '../triage/run-triage.types.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import type { ListArgs } from './args.types.ts';
import type { IssuePorts, IssueSettings } from './issue-command.types.ts';
import { claudeNotice } from './claude-notice.pure.ts';
import { printable } from './printable.pure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { under } from './propose.impure.ts';

const NO_LIST = 'read the config: the config names no list: add "list" with the fields that are its columns';

const LABELS_ONLY = 'a list asks for labels only: the guards, `decisions` and `prepare` of the config do nothing here';

const NOTHING_LEFT = 'no ticket is left to triage';

interface ListRequest {
  readonly ports: IssuePorts;
  readonly settings: IssueSettings;
  readonly io: Io;
  readonly cwd: AbsolutePath;
  readonly args: ListArgs;
  readonly config: TriageConfig;
}

interface Work {
  readonly listed: readonly Listed[];
  readonly cases: readonly Triable[];
  readonly unreadable: readonly (readonly [string, AgentRun])[];
  readonly leftOut: readonly LeftOut[];
}

function say({ io }: ListRequest, text: string): void {
  io.err(`issue triage: ${printable(text)}\n`);
}

function workOf(entries: readonly FileEntry[], config: TriageConfig): Work {
  const leftOut = entries.flatMap((entry) => {
    const reason = 'ticket' in entry ? notWaitingInFile(entry.ticket, config) : undefined;
    return reason === undefined ? [] : [{ id: entry.id, reason }];
  });
  const left = new Set(leftOut.map(({ id }) => id));
  const waiting = entries.filter(({ id }) => !left.has(id));
  return {
    listed: waiting.map((entry) => ({ id: entry.id, title: 'ticket' in entry ? entry.ticket.title : entry.title })),
    cases: waiting.flatMap((entry) =>
      'ticket' in entry ? [{ id: entry.id, ticket: withoutCommentsOfTriage(entry.ticket) }] : [],
    ),
    unreadable: waiting.flatMap((entry) =>
      'problem' in entry ? [[entry.id, { kind: 'refused', problems: [entry.problem] }] as const] : [],
    ),
    leftOut,
  };
}

function measuredBy(request: ListRequest, source: AbsolutePath, commit: string) {
  const { ports, config, args, settings } = request;
  const { fs, hash, assets, agentHarness, clock } = ports;
  const read = fs.read(source);
  const skill = skillText(assets);
  return {
    at: new Date(clock.now()).toISOString(),
    hancrafted: settings.version,
    hashes: {
      set: hash.sha256(read.kind === 'text' ? read.text : ''),
      reading: hash.sha256(readingText(config)),
      config: hash.sha256(fieldsText(config.fields)),
      skill: hash.sha256(skill),
      message: hash.sha256(messageWithoutTicket(skill, config.fields)),
    },
    agent: args.agent,
    standIn: agentHarness.traits(args.agent).standIn === true,
    model: args.model ?? DEFAULT_MODEL,
    effort: args.effort ?? null,
    codeAt: commit,
    source,
    rules: rulesOf(config),
    columns: columnsOf(config),
  };
}

function fileOf({ ports, config, cwd }: ListRequest, at: string): AbsolutePath {
  const folder = dataFolder(ports.machine, projectOf(config, cwd), 'lists');
  return `${folder}/${at.replace(/[:.]/g, '')}-${ports.machine.randomId().slice(0, 8)}.json` as AbsolutePath;
}

function keeperOf(request: ListRequest, work: Work, made: ReturnType<typeof measuredBy>) {
  const file = fileOf(request, made.at);
  const runs = new Map(work.unreadable);
  const selected = work.listed.map(({ id }) => id);
  const read = { ticketHashes: ticketHashesOf(request.ports.hash, work.cases), leftOut: work.leftOut };
  const store = (): void => {
    const results = Object.fromEntries([...runs].map(([id, agent]) => [id, { agent }]));
    writeResult(request.ports.fs, file, {
      ...made,
      ...read,
      selected,
      notSelected: [],
      complete: leftIn({ selected, results }).length === 0,
      results,
    } satisfies ScoreResult);
  };
  const keep = (id: string, run: AgentRun): void => {
    runs.set(id, run);
    store();
    say(request, `ticket ${id} ${run.kind === 'proposed' ? 'is done' : 'failed'} (${runs.size} of ${selected.length})`);
  };
  return { file, runs, store, keep };
}

function triageOf({ ports, config, cwd, args }: ListRequest, commit: string): TriageRun {
  const { agent, model, effort } = args;
  const { agentHarness, assets } = ports;
  const place = { cwd, commit, timeoutMilliseconds: LIMIT_MILLISECONDS };
  return { agentHarness, assets, config, ...place, agent, model, effort };
}

async function triaged(request: ListRequest, source: AbsolutePath, work: Work) {
  const { ports, config, cwd, args } = request;
  const commit = await headCommit(ports, cwd);
  const { file, runs, store, keep } = keeperOf(request, work, measuredBy(request, source, commit));
  const stopped = () => say(request, `${FAILURES_IN_A_ROW} runs failed in a row, so no further ticket starts`);
  if (args.agent === 'claude') say(request, claudeNotice(ports.fs.read(under(cwd, 'AGENTS.md'))));
  if (asksForEvidence(config)) say(request, LABELS_ONLY);
  store();
  const triage = triageOf(request, commit);
  const attempt = async ({ ticket }: (typeof work.cases)[number]) => agentRunOf(await runTriage(triage, ticket));
  await runCases({ attempt, width: args.parallel, keep, stopped }, work.cases);
  return { file, rows: rowsOf(work.listed, runs, config), leftOut: work.leftOut };
}

function loaded({ ports, cwd, args, config }: ListRequest) {
  const source = under(cwd, args.tickets);
  const work = workOf(fileTicketSource(ports, source, config.ticketFile).entries(), config);
  return { source, work };
}

function printList(request: ListRequest, list: readonly string[], printed: Printed): void {
  const { io, args } = request;
  if (args.json) io.out(jsonListText(printed));
  else io.out(args.csv ? csvText(printed, list) : tableText(printed, list));
  if (args.csv) for (const { reason } of printed.leftOut) say(request, `left out: ${reason}`);
}

const refused = (request: ListRequest, reason: string): ExitCode => {
  say(request, reason);
  return 2;
};

export async function listTickets(request: ListRequest): Promise<ExitCode> {
  const { list } = request.config;
  if (list === undefined) return refused(request, NO_LIST);
  let tickets: ReturnType<typeof loaded>;
  try {
    tickets = loaded(request);
  } catch (error) {
    return refused(request, reasonOf(error));
  }
  const { source, work } = tickets;
  const done = await triaged(request, source, work);
  printList(request, list, done);
  say(request, `result ${done.file}`);
  if (done.rows.length === 0) say(request, NOTHING_LEFT);
  return done.rows.length === 0 || done.rows.some((row) => 'problem' in row) ? 1 : 0;
}
