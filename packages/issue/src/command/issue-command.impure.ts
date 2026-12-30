import type { AbsolutePath, Command, ExitCode, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import { decisionStore } from '../record/decision-store.impure.ts';
import { scoreChecks } from '../replay/checks-command.impure.ts';
import { exposedKeyProblem } from '../score/requesty-key.pure.ts';
import { githubTracker } from '../ticket/github-tracker.impure.ts';
import { listTickets } from './list-tickets.impure.ts';
import { compare } from './compare.impure.ts';
import { HELP, parseArgs, USAGE } from './args.pure.ts';
import type { AllArgs, IssueArgs, ListArgs, SummaryArgs, TriageArgs } from './args.types.ts';
import type { IssuePorts, IssueSettings, Tracked, Triage } from './issue-command.types.ts';
import { missingLabelProblems } from './missing-labels.impure.ts';
import { printTriaged, warnUnreadable } from './print-triaged.impure.ts';
import { printable } from './printable.pure.ts';
import { under } from './propose.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { problemText } from './report.pure.ts';
import { score } from './score-command.impure.ts';
import { summary } from './summary.impure.ts';
import { triageAll } from './triage-all.impure.ts';
import { triageTicket } from './triage-ticket.impure.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const NO_TRACKER = 'read the config: the config names no tracker: add "tracker" or use --tickets';

const NEEDS_TRACKER = 'read the config: the config names no tracker: add "tracker"';

interface Run {
  readonly ports: IssuePorts;
  readonly settings: IssueSettings;
  readonly io: Io;
  readonly cwd: AbsolutePath;
}

function usageError(io: Io, reason: string): ExitCode {
  io.err(`issue: ${reason}\n${USAGE}\n`);
  return 2;
}

function configError(io: Io, problems: readonly string[]): ExitCode {
  io.err(problemText(problems));
  return 2;
}

function refused(io: Io, problems: readonly string[]): ExitCode {
  io.err(problemText(problems));
  return 1;
}

const unknownEffort = ({ ports }: Run, { agent, effort }: TriageArgs | AllArgs | ListArgs): boolean =>
  effort !== undefined && !ports.agentHarness.traits(agent).efforts.includes(effort);

function trackedBy({ ports, cwd }: Run, { tracker }: TriageConfig): Tracked | undefined {
  if (tracker === undefined) return undefined;
  const { repository } = tracker;
  return { tracker: githubTracker(ports, { repository, cwd }), store: decisionStore(ports, repository) };
}

async function withConfig(
  { ports, io, cwd }: Run,
  file: string | undefined,
  work: (config: TriageConfig) => Promise<ExitCode>,
): Promise<ExitCode> {
  const loaded = loadConfig(ports.fs, under(cwd, file ?? CONFIG_FILE));
  if (loaded.kind === 'parsed') return work(loaded.config);
  return configError(
    io,
    loaded.problems.map((problem) => `read the config: ${problem}`),
  );
}

async function one(run: Run, args: TriageArgs, config: TriageConfig): Promise<ExitCode> {
  if (args.tickets === undefined && config.tracker === undefined) return configError(run.io, [NO_TRACKER]);
  const { ports, cwd, io } = run;
  const startedAt = ports.clock.now();
  const tracked = args.tickets === undefined ? trackedBy(run, config) : undefined;
  const triage: Triage = { ports, config, cwd, tracked };
  if (tracked !== undefined) warnUnreadable(io, tracked.store);
  const missing = await missingLabelProblems(triage, args.write);
  if (missing.length > 0) return refused(io, missing);
  const triaged = await triageTicket(triage, { args, startedAt });
  printTriaged(run.io, args, triaged);
  return triaged.kind === 'failed' ? 1 : 0;
}

async function all(run: Run, args: AllArgs, config: TriageConfig): Promise<ExitCode> {
  const { ports, cwd, io } = run;
  const tracked = trackedBy(run, config);
  if (tracked === undefined) return configError(io, [NEEDS_TRACKER]);
  warnUnreadable(io, tracked.store);
  const missing = await missingLabelProblems({ ports, config, cwd, tracked }, args.write);
  if (missing.length > 0) return refused(io, missing);
  return triageAll({ ports, config, cwd, tracked, args, io });
}

async function summarize(run: Run, args: SummaryArgs, config: TriageConfig): Promise<ExitCode> {
  const tracked = trackedBy(run, config);
  if (tracked === undefined) return configError(run.io, [NEEDS_TRACKER]);
  return summary({ ...tracked, config, args, io: run.io });
}

type Work = Exclude<IssueArgs, { readonly kind: 'help' | 'usage' | 'score' | 'checks' | 'compare' }>;

function refusedStart(run: Run, args: TriageArgs | AllArgs | ListArgs): ExitCode | undefined {
  const exposed = exposedKeyProblem(run.ports.machine.variables);
  if (exposed !== undefined) return configError(run.io, [exposed]);
  if (!unknownEffort(run, args)) return undefined;
  return usageError(run.io, `${args.agent} has no effort ${JSON.stringify(args.effort)}`);
}

async function worked(run: Run, parsed: Work): Promise<ExitCode> {
  const refusal = parsed.kind === 'summary' ? undefined : refusedStart(run, parsed.args);
  if (refusal !== undefined) return refusal;
  return withConfig(run, parsed.args.config, (config) => {
    if (parsed.kind === 'triage') return one(run, parsed.args, config);
    if (parsed.kind === 'list') return listTickets({ ...run, args: parsed.args, config });
    return parsed.kind === 'all' ? all(run, parsed.args, config) : summarize(run, parsed.args, config);
  });
}

export function createIssueCommand(ports: IssuePorts, settings: IssueSettings): Command {
  return {
    name: 'issue',
    summary: 'Triage tickets: propose or set their labels, show what became of each decision, and score the labels',
    async run(argv, io, cwd) {
      const parsed = parseArgs(argv);
      if (parsed.kind === 'usage') return usageError(io, parsed.reason);
      if (parsed.kind === 'help') {
        io.out(HELP);
        return 0;
      }
      if (parsed.kind === 'compare') return compare({ fs: ports.fs, io, cwd, args: parsed.args });
      if (parsed.kind === 'score') return score({ ports, settings, io, cwd, args: parsed.args });
      if (parsed.kind === 'checks') return scoreChecks({ ports, settings, io, cwd, args: parsed.args });
      return worked({ ports, settings, io, cwd }, parsed).catch((error: unknown) => {
        io.err(`issue: ${printable(reasonOf(error))}\n`);
        return 1;
      });
    },
  };
}
