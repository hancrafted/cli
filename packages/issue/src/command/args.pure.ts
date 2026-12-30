import { CHECKS_HELP, checksOf } from '../replay/replay-args.pure.ts';
import type { AgentArgs, IssueArgs, TriageAgent, Words } from './args.types.ts';
import { SCORE_HELP, scoreOf } from './score-args.pure.ts';
import { wordsOf } from './words.pure.ts';

export const USAGE = `usage: hancrafted issue triage <ticket> [--write] [--tickets <file.json>] [options]
       hancrafted issue triage --all [--write] [--limit <n>] [--again] [options]
       hancrafted issue triage --all --tickets <file.json> [--parallel <n>] [--csv] [options]
       hancrafted issue score checks --clones <folder> [options]
       hancrafted issue compare <result> <result> [--json]
       hancrafted issue summary [--since <date>] [--offline] [--config <file>] [--json]
                [--agent copilot|claude] [--model <name>] [--effort <level>]
options: [--config <file>] [--agent copilot|claude] [--model <name>] [--effort <level>] [--json]`;

export const HELP = `${USAGE}

triage proposes labels for a waiting ticket. It writes to the tracker only with --write, and then only what the
config allows. compare shows what changed between two stored results of the same ticket file: of a list or of a
score. summary shows for each part the step that counts and why, and for each ticket the newest run, the newest proposal
and what the Maintainer did with it. It judges the steps for --agent, --model and --effort, or without them for those of
the newest recorded run.

When a transition of the config has a guard, triage also asks for evidence, runs its scripts in a sandbox and proposes the
state that they show. A list asks for labels only.

  --write                Write the triage comment, and the labels and moves of each part that is on step 2.
  --all                  Triage all waiting tickets whose author may write to the repository, oldest first.
                         With --tickets, list the tickets of the file, and write nothing.
  --limit <n>            With --all, run the agent for at most this many tickets.
  --parallel <n>         With --all and --tickets, how many agents run at a time. Default: 4.
  --csv                  With --all and --tickets, print the list as CSV.
  --again                With --all, also triage a ticket again that did not change since its last triage.
                         Without it, --all skips a ticket whose text, sent comments and labels are those that the
                         triage comment holds a hash of. A changed config, skill, agent or model starts no new run.
                         Without --write no hash is written, so --all triages the same tickets each time.
  --tickets <file.json>  Read the ticket from a file instead of from GitHub. The file holds the array that
                         gh issue list --limit 10000 --json number,title,body,labels,state,author,updatedAt,comments
                         prints. Without --limit it prints 30 tickets at most.
                         With ticketFile in the config, it is a file of your own, and each of its tickets is
                         triaged. ticketFile gives the names of its keys.
  --config <file>        The config of triage. Default: issue-triage.config.yaml in the working directory.
  --agent <name>         copilot (default) or claude.
  --model <name>         The model of the agent. Default: the default of the agent.
  --effort <level>       The effort of the agent.
  --since <date>         With summary, only tickets whose newest run is since this date, such as 2026-12-01.
  --offline              With summary, do not read the tracker. Verdicts are then unknown.
  --json                 Print JSON.

Exit codes: 0 nothing failed, 1 refused or failed, 2 usage or config error.

${SCORE_HELP}
${CHECKS_HELP}`;

const HELP_FLAGS: readonly string[] = ['--help', '-h'];

const AGENTS: readonly TriageAgent[] = ['copilot', 'claude'];

const COUNT = /^[1-9][0-9]*$/;

const DATE = /^\d{4}-\d{2}-\d{2}(T.+)?$/;

const AGENT_WORDS: readonly string[] = ['--config', '--agent', '--model', '--effort', '--json', '--write'];

const TAKEN = {
  triage: [...AGENT_WORDS, '--tickets'],
  all: [...AGENT_WORDS, '--all', '--limit', '--again'],
  list: [...AGENT_WORDS, '--all', '--tickets', '--parallel', '--csv'],
  summary: ['--config', '--json', '--since', '--offline', '--agent', '--model', '--effort'],
};

const usage = (reason: string): IssueArgs => ({ kind: 'usage', reason });

const isAgent = (name: string): name is TriageAgent => AGENTS.some((agent) => agent === name);

function misplaced({ options, switches }: Words, form: keyof typeof TAKEN, name: string): string | undefined {
  const word = [...Object.keys(options), ...switches].find((each) => !TAKEN[form].includes(each));
  return word === undefined ? undefined : `${name} does not take ${word}`;
}

function agentArgs({ options, switches }: Words): AgentArgs | string {
  const agent = options['--agent'] ?? 'copilot';
  if (!isAgent(agent)) return `only copilot and claude run isolated, not ${agent}`;
  return {
    agent,
    json: switches.includes('--json'),
    write: switches.includes('--write'),
    config: options['--config'],
    model: options['--model'],
    effort: options['--effort'],
  };
}

const CONTROL_OR_BIDIRECTIONAL = /[\p{Cc}\p{Bidi_Control}]/u;

function ticketProblem(tickets: readonly string[], fromFile: boolean): string | undefined {
  if (tickets.length !== 1) return 'triage needs one ticket';
  const [ticket = ''] = tickets;
  if (fromFile) {
    return CONTROL_OR_BIDIRECTIONAL.test(ticket) ? 'the name of a ticket holds no control character' : undefined;
  }
  return COUNT.test(ticket) ? undefined : `a ticket is a number such as 12, not ${JSON.stringify(ticket)}`;
}

function oneOf(words: Words): IssueArgs {
  const [, ...tickets] = words.positionals;
  const file = words.options['--tickets'];
  const problem = ticketProblem(tickets, file !== undefined) ?? misplaced(words, 'triage', 'triage of one ticket');
  if (problem !== undefined) return usage(problem);
  const shared = agentArgs(words);
  if (typeof shared === 'string') return usage(shared);
  if (shared.write && file !== undefined) return usage('--write needs the tracker: a ticket file takes no writes');
  return { kind: 'triage', args: { ...shared, ticket: tickets[0] ?? '', tickets: file } };
}

function allOf(words: Words): IssueArgs {
  const problem =
    words.positionals.length > 1 ? 'triage --all names no ticket' : misplaced(words, 'all', 'triage --all');
  if (problem !== undefined) return usage(problem);
  const limit = words.options['--limit'];
  if (limit !== undefined && !COUNT.test(limit)) return usage('--limit must be a whole number above 0');
  const shared = agentArgs(words);
  if (typeof shared === 'string') return usage(shared);
  const args = {
    ...shared,
    again: words.switches.includes('--again'),
    ...(limit === undefined ? {} : { limit: Number(limit) }),
  };
  return { kind: 'all', args };
}

function listProblem({ options, switches }: Words): string | undefined {
  if (switches.includes('--write')) return '--write needs the tracker: a ticket file takes no writes';
  if (switches.includes('--json') && switches.includes('--csv')) return '--json and --csv do not go together';
  if (!COUNT.test(options['--parallel'] ?? '4')) return '--parallel needs a whole number above 0';
  return undefined;
}

function listOf(words: Words): IssueArgs {
  const problem =
    words.positionals.length > 1
      ? 'triage --all names no ticket'
      : (listProblem(words) ?? misplaced(words, 'list', 'triage --all --tickets'));
  if (problem !== undefined) return usage(problem);
  const shared = agentArgs(words);
  if (typeof shared === 'string') return usage(shared);
  const tickets = words.options['--tickets'] ?? '';
  const parallel = Number(words.options['--parallel'] ?? '4');
  return { kind: 'list', args: { ...shared, tickets, parallel, csv: words.switches.includes('--csv') } };
}

function summaryProblem(words: Words): string | undefined {
  const { '--agent': agent = 'copilot' } = words.options;
  if (!isAgent(agent)) return `only copilot and claude run isolated, not ${agent}`;
  return words.positionals.length > 1 ? 'summary names no ticket' : misplaced(words, 'summary', 'summary');
}

function summaryOf(words: Words): IssueArgs {
  const { '--agent': agent } = words.options;
  const problem = summaryProblem(words);
  if (problem !== undefined) return usage(problem);
  const since = words.options['--since'];
  if (since !== undefined && !(DATE.test(since) && !Number.isNaN(Date.parse(since))))
    return usage('--since must be a date such as 2026-12-01');
  const args = {
    agent: agent as TriageAgent | undefined,
    model: words.options['--model'],
    effort: words.options['--effort'],
    json: words.switches.includes('--json'),
    offline: words.switches.includes('--offline'),
    since,
    config: words.options['--config'],
  };
  return { kind: 'summary', args };
}

function triageOf(words: Words): IssueArgs {
  if (!words.switches.includes('--all')) return oneOf(words);
  return words.options['--tickets'] === undefined ? allOf(words) : listOf(words);
}

function compareOf(words: Words): IssueArgs {
  const [, first, second, ...more] = words.positionals;
  if (first === undefined || second === undefined || more.length > 0) return usage('compare needs two results');
  const foreign = [...Object.keys(words.options), ...words.switches].find((name) => name !== '--json');
  if (foreign !== undefined) return usage(`compare does not take ${foreign}`);
  return { kind: 'compare', args: { first, second, json: words.switches.includes('--json') } };
}

const SUBCOMMANDS: ReadonlyMap<string, (words: Words) => IssueArgs> = new Map([
  ['triage', triageOf],
  ['summary', summaryOf],
  ['compare', compareOf],
  ['score', (words) => (words.positionals[1] === 'checks' ? checksOf(words) : scoreOf(words))],
  ['refine', () => usage('refine is a reserved name: it has no command yet')],
]);

export function parseArgs(argv: readonly string[]): IssueArgs {
  if (argv.some((argument) => HELP_FLAGS.includes(argument))) return { kind: 'help' };
  const words = wordsOf(argv);
  if (typeof words === 'string') return usage(words);
  const [subcommand = ''] = words.positionals;
  return SUBCOMMANDS.get(subcommand)?.(words) ?? usage('name the subcommand: triage, compare, summary or score');
}
