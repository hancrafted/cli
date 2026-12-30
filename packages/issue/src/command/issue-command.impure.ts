import type { AbsolutePath, Command, ExitCode, Io } from '@hancrafted/kernel';
import { loadConfig } from '../config/load-config.impure.ts';
import { exposedKeyProblem } from '../score/requesty-key.pure.ts';
import type { Outcome } from '../triage/outcome.types.ts';
import { HELP, parseArgs, USAGE } from './args.pure.ts';
import type { TriageArgs } from './args.types.ts';
import type { IssuePorts, IssueSettings } from './issue-command.types.ts';
import { propose, under } from './propose.impure.ts';
import { jsonText, problemText, proposalText } from './report.pure.ts';
import { score } from './score-command.impure.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const NO_TRACKER = 'read the config: the config names no tracker: add "tracker" or use --tickets';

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

function report(io: Io, args: TriageArgs, outcome: Outcome): ExitCode {
  if (args.json) io.out(jsonText(args, outcome));
  else if (outcome.kind === 'proposed') io.out(proposalText(args.ticket, outcome));
  else io.err(problemText(outcome.problems, outcome.refusedConnections));
  return outcome.kind === 'proposed' ? 0 : 1;
}

const unknownEffort = ({ ports }: Run, { agent, effort }: TriageArgs): boolean =>
  effort !== undefined && !ports.agentHarness.traits(agent).efforts.includes(effort);

async function triage(run: Run, args: TriageArgs): Promise<ExitCode> {
  const { ports, io, cwd } = run;
  const exposed = exposedKeyProblem(ports.machine.variables);
  if (exposed !== undefined) return configError(io, [exposed]);
  if (unknownEffort(run, args)) return usageError(io, `${args.agent} has no effort ${JSON.stringify(args.effort)}`);
  const loaded = loadConfig(ports.fs, under(cwd, args.config ?? CONFIG_FILE));
  if (loaded.kind === 'refused') {
    return configError(
      io,
      loaded.problems.map((problem) => `read the config: ${problem}`),
    );
  }
  const { config } = loaded;
  if (args.tickets === undefined && config.tracker === undefined) return configError(io, [NO_TRACKER]);
  return report(io, args, await propose({ ports, args, config, cwd }));
}

export function createIssueCommand(ports: IssuePorts, settings: IssueSettings): Command {
  return {
    name: 'issue',
    summary: 'Triage tickets and score the labels against closed ones',
    async run(argv, io, cwd) {
      const parsed = parseArgs(argv);
      if (parsed.kind === 'usage') return usageError(io, parsed.reason);
      if (parsed.kind === 'help') {
        io.out(HELP);
        return 0;
      }
      if (parsed.kind === 'score') return score({ ports, settings, io, cwd, args: parsed.args });
      return triage({ ports, io, cwd }, parsed.args);
    },
  };
}
