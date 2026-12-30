import type { IssueArgs, Words } from '../command/args.types.ts';
import { agentProblem, DEFAULT_PARALLEL, namesIn, WHOLE } from '../command/score-args.pure.ts';
import type { ChecksArgs } from './replay-args.types.ts';

export const CHECKS_USAGE = `usage: hancrafted issue score checks --clones <folder> [--only <case,...> | --bugs] [--model <name>]
           [--agent copilot|claude] [--effort <level>] [--parallel <n>]
       hancrafted issue score checks --clones <folder> --continue <result> [--parallel <n>]
       hancrafted issue score checks --rescore <result>
       each with [--set <folder>] [--config <file>] [--json]`;

export const CHECKS_HELP = `${CHECKS_USAGE}

Replays closed tickets on the code before and after their real change and says how often an agent's check is right.
A real agent needs EVALS_LIVE=1.

  --clones <folder>      The folder with one clone for each repository of the set, named like it. They are only read.
  --set <folder>         The folder with set.json and already-solved.json. Default: evals/issue/checks. The prepare
                         commands of set.json run outside the sandbox, so use only a set that you trust.
  --only <case,...>      Run only these cases. No bar is met.
  --bugs                 Run only the bugs. No bar is met.
  --continue <result>    Grade what is not graded in a stored result, then run what has no answer, with its agent and
                         model.
  --rescore <result>     Score a stored result again with already-solved.json of today. No agent starts.

Without --model, or with a name by which the agent's CLI chooses the model itself, such as auto, the model is unknown,
and no bar is met.

Exit codes: 0 both bars are met, 1 not, 2 usage, config, set or result error.
`;

const FILES = ['--set', '--config', '--json'];

const ALLOWED: Readonly<Record<ChecksArgs['mode'], readonly string[]>> = {
  run: [...FILES, '--clones', '--only', '--bugs', '--agent', '--model', '--effort', '--parallel'],
  continue: [...FILES, '--clones', '--continue', '--parallel'],
  rescore: [...FILES, '--rescore'],
};

const usage = (reason: string): IssueArgs => ({ kind: 'usage', reason });

function modeOf({ options }: Words): ChecksArgs['mode'] {
  if (options['--rescore'] !== undefined) return 'rescore';
  return options['--continue'] === undefined ? 'run' : 'continue';
}

function runProblem({ options, switches }: Words): string | undefined {
  if (namesIn(options['--only'])?.includes('') === true) return '--only needs the names of cases, with a comma between';
  if (switches.includes('--bugs') && options['--only'] !== undefined) return '--bugs and --only do not go together';
  return agentProblem(options['--agent']);
}

function foreignProblem({ positionals, options, switches }: Words, mode: ChecksArgs['mode']): string | undefined {
  if (positionals.length > 2) return 'score checks takes no further word';
  const foreign = [...Object.keys(options), ...switches].find((name) => !ALLOWED[mode].includes(name));
  return foreign === undefined ? undefined : `score checks does not take ${foreign} here`;
}

function neededProblem({ options }: Words, mode: ChecksArgs['mode']): string | undefined {
  if (mode !== 'rescore' && options['--clones'] === undefined) return 'score checks needs --clones';
  if (!WHOLE.test(options['--parallel'] ?? DEFAULT_PARALLEL)) return '--parallel needs a whole number above 0';
  return undefined;
}

function problemOf(words: Words): string | undefined {
  const mode = modeOf(words);
  const problem = foreignProblem(words, mode) ?? neededProblem(words, mode);
  return problem ?? (mode === 'run' ? runProblem(words) : undefined);
}

function newArgsOf({ options, switches }: Words) {
  return {
    mode: 'run' as const,
    agent: options['--agent'] === 'claude' ? ('claude' as const) : ('copilot' as const),
    model: options['--model'],
    effort: options['--effort'],
    only: namesIn(options['--only']),
    bugs: switches.includes('--bugs'),
  };
}

function argsOf(words: Words): ChecksArgs {
  const { options, switches } = words;
  const files = { json: switches.includes('--json'), set: options['--set'], config: options['--config'] };
  const mode = modeOf(words);
  if (mode === 'rescore') return { ...files, mode, result: options['--rescore'] ?? '' };
  const shared = { ...files, clones: options['--clones'] ?? '', parallel: Number(options['--parallel'] ?? '4') };
  if (mode === 'continue') return { ...shared, mode, result: options['--continue'] ?? '' };
  return { ...shared, ...newArgsOf(words) };
}

export function checksOf(words: Words): IssueArgs {
  const problem = problemOf(words);
  return problem === undefined ? { kind: 'checks', args: argsOf(words) } : usage(problem);
}
