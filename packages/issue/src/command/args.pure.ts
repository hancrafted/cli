import type { IssueArgs, TriageAgent, Words } from './args.types.ts';
import { SCORE_USAGE, scoreOf } from './score-args.pure.ts';
import { wordsOf } from './words.pure.ts';

export const USAGE =
  'usage: hancrafted issue triage <ticket> [--tickets <file.json>] [--config <file>] [--agent copilot|claude] [--model <name>] [--effort <level>] [--json]';

const TRIAGE_OPTIONS: readonly string[] = ['--tickets', '--config', '--agent', '--model', '--effort'];

export const HELP = `${USAGE}

Prints a proposal of labels for one waiting ticket and writes nothing.

  --tickets <file.json>  Read the ticket from a file instead of from GitHub. The file holds the array that
                         gh issue list --limit 10000 --json number,title,body,labels,state,author,updatedAt,comments
                         prints. Without --limit it prints 30 tickets at most.
  --config <file>        The config of triage. Default: issue-triage.config.yaml in the working directory.
  --agent <name>         copilot (default) or claude.
  --model <name>         The model of the agent. Default: the default of the agent.
  --effort <level>       The effort of the agent.
  --json                 Print one JSON object.

Exit codes: 0 a valid proposal, 1 refused or failed, 2 usage or config error.

${SCORE_USAGE}

Runs triage over the closed tickets of a set, stores the result and scores the labels against what the history
did. A real agent and --jev need EVALS_LIVE=1.

  --continue <result>    Run the cases of a stored result that have no answer yet, with its agent and model.
  --jev <result>         Ask the classifier Jev for the cases of a stored result. No agent starts. It needs a key
                         in REQUESTY_API_KEY, and no agent starts while that is set.
  --rescore <result>     Score a stored result again with the corrections of today. No agent starts.

Exit codes: 0 every bar is met, 1 not, 2 usage, config, set or result error.
`;

const HELP_FLAGS: readonly string[] = ['--help', '-h'];

const AGENTS: readonly TriageAgent[] = ['copilot', 'claude'];

const DIGITS = /^[0-9]+$/;

const usage = (reason: string): IssueArgs => ({ kind: 'usage', reason });

const isAgent = (name: string): name is TriageAgent => AGENTS.some((agent) => agent === name);

function ticketProblem(tickets: readonly string[]): string | undefined {
  if (tickets.length !== 1) return 'triage needs one ticket';
  return DIGITS.test(tickets[0] ?? '') ? undefined : `a ticket is a number, not ${JSON.stringify(tickets[0])}`;
}

function foreignOption({ options }: Words): string | undefined {
  const name = Object.keys(options).find((each) => !TRIAGE_OPTIONS.includes(each));
  return name === undefined ? undefined : `unknown option ${name}`;
}

function triageOf(words: Words): IssueArgs {
  const { positionals, options, json } = words;
  const [, ...tickets] = positionals;
  const problem = foreignOption(words) ?? ticketProblem(tickets);
  if (problem !== undefined) return usage(problem);
  const agent = options['--agent'] ?? 'copilot';
  if (!isAgent(agent)) return usage(`only copilot and claude run isolated, not ${agent}`);
  const args = {
    ticket: tickets[0] ?? '',
    agent,
    json,
    tickets: options['--tickets'],
    config: options['--config'],
    model: options['--model'],
    effort: options['--effort'],
  };
  return { kind: 'triage', args };
}

export function parseArgs(argv: readonly string[]): IssueArgs {
  if (argv.some((argument) => HELP_FLAGS.includes(argument))) return { kind: 'help' };
  const words = wordsOf(argv);
  if (typeof words === 'string') return usage(words);
  const [subcommand] = words.positionals;
  if (subcommand === 'refine') return usage('refine is a reserved name: it has no command yet');
  if (subcommand === 'score') return scoreOf(words);
  if (subcommand !== 'triage') return usage('name the subcommand: triage or score');
  return triageOf(words);
}
