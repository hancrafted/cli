import type { AbsolutePath, Command, ExitCode, Io } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import { decisionStore } from '../record/decision-store.impure.ts';
import { githubTracker } from '../ticket/github-tracker.impure.ts';
import { HELP, parseArgs, USAGE } from './args.pure.ts';
import type { AllArgs, IssueArgs, SummaryArgs, TriageArgs } from './args.types.ts';
import type { IssuePorts, Triage } from './issue-command.types.ts';
import { printTriaged, warnUnreadable } from './print-triaged.impure.ts';
import { under } from './propose.impure.ts';
import { printable, problemText } from './report.pure.ts';
import { summary } from './summary.impure.ts';
import { triageAll } from './triage-all.impure.ts';
import { triageTicket } from './triage-ticket.impure.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const NO_TRACKER = 'read the config: the config names no tracker: add "tracker" or use --tickets';

const NEEDS_TRACKER = 'read the config: the config names no tracker: add "tracker"';

interface Run {
  readonly ports: IssuePorts;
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

const unknownEffort = ({ ports }: Run, { agent, effort }: TriageArgs | AllArgs): boolean =>
  effort !== undefined && !ports.agentHarness.traits(agent).efforts.includes(effort);

function trackerOf({ ports, cwd }: Run, { tracker }: TriageConfig) {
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
  const { ports, cwd } = run;
  const recorded = args.tickets === undefined ? trackerOf(run, config) : undefined;
  const triage: Triage = { ports, config, cwd, ...recorded };
  if (recorded !== undefined) warnUnreadable(run.io, recorded.store);
  const triaged = await triageTicket(triage, { args, startedAt: ports.clock.now() });
  printTriaged(run.io, args, triaged);
  return triaged.kind === 'failed' ? 1 : 0;
}

async function all(run: Run, args: AllArgs, config: TriageConfig): Promise<ExitCode> {
  const found = trackerOf(run, config);
  if (found === undefined) return configError(run.io, [NEEDS_TRACKER]);
  return triageAll({ ...run, ...found, config, args });
}

async function summarize(run: Run, args: SummaryArgs, config: TriageConfig): Promise<ExitCode> {
  const found = trackerOf(run, config);
  if (found === undefined) return configError(run.io, [NEEDS_TRACKER]);
  return summary({ ...found, config, args, io: run.io });
}

type Work = Exclude<IssueArgs, { readonly kind: 'help' | 'usage' }>;

async function worked(run: Run, parsed: Work): Promise<ExitCode> {
  if (parsed.kind !== 'summary' && unknownEffort(run, parsed.args))
    return usageError(run.io, `${parsed.args.agent} has no effort ${JSON.stringify(parsed.args.effort)}`);
  return withConfig(run, parsed.args.config, (config) => {
    if (parsed.kind === 'triage') return one(run, parsed.args, config);
    return parsed.kind === 'all' ? all(run, parsed.args, config) : summarize(run, parsed.args, config);
  });
}

export function createIssueCommand(ports: IssuePorts): Command {
  return {
    name: 'issue',
    summary: 'Triage a ticket: propose its labels',
    async run(argv, io, cwd) {
      const parsed = parseArgs(argv);
      if (parsed.kind === 'usage') return usageError(io, parsed.reason);
      if (parsed.kind === 'help') {
        io.out(HELP);
        return 0;
      }
      return worked({ ports, io, cwd }, parsed).catch((error: unknown) => {
        io.err(`issue: ${printable(error instanceof Error ? error.message : String(error))}\n`);
        return 1;
      });
    },
  };
}
