import type { IssueArgs, NewRunArgs, ScoreArgs, TriageAgent, Words } from './args.types.ts';

export const SCORE_USAGE = `usage: hancrafted issue score labels --model <name> [--agent copilot|claude] [--effort <level>] [--only <case,...>] [--parallel <n>]
       hancrafted issue score labels --continue <result> [--parallel <n>]
       hancrafted issue score labels --jev <result>
       hancrafted issue score labels --rescore <result>
       each with [--set <folder>] [--config <file>] [--json]`;

const FILES = ['--set', '--config'];

const OF_A_RUN = ['--agent', '--model', '--effort', '--parallel', '--only'];

const STORED = ['--rescore', '--jev', '--continue'] as const;

const ALLOWED: Readonly<Record<(typeof STORED)[number], readonly string[]>> = {
  '--rescore': FILES,
  '--jev': FILES,
  '--continue': [...FILES, '--parallel'],
};

export const SCORE_OPTIONS: readonly string[] = [...FILES, ...OF_A_RUN, ...STORED];

const WHOLE = /^[1-9][0-9]*$/;

const DEFAULT_PARALLEL = '4';

const AGENTS: readonly TriageAgent[] = ['copilot', 'claude'];

type Options = Words['options'];

const usage = (reason: string): IssueArgs => ({ kind: 'usage', reason });

const givenIn = (options: Options) => STORED.filter((name) => Object.hasOwn(options, name));

function storedProblem(options: Options): string | undefined {
  const [stored, second] = givenIn(options);
  if (stored === undefined) return undefined;
  if (second !== undefined) return `${stored} and ${second} do not go together`;
  const refused = Object.keys(options).find((name) => name !== stored && !ALLOWED[stored].includes(name));
  return refused === undefined ? undefined : `${stored} takes no ${refused}, because the result holds the run`;
}

function agentProblem(agent: string | undefined): string | undefined {
  if (agent === undefined || AGENTS.some((each) => each === agent)) return undefined;
  return `only copilot and claude run isolated, not ${agent}`;
}

const namesIn = (only: string | undefined): readonly string[] | undefined =>
  only?.split(',').map((name) => name.trim());

function runProblem(options: Options): string | undefined {
  if (givenIn(options).length > 0) return undefined;
  if (options['--model'] === undefined) return 'a run needs --model, so that the result names what it measured';
  if (namesIn(options['--only'])?.includes('') === true) return '--only needs the names of cases, with a comma between';
  return agentProblem(options['--agent']);
}

function problemOf({ positionals, options }: Words): string | undefined {
  if (positionals.join(' ') !== 'score labels') return 'score takes one word: labels';
  const foreign = Object.keys(options).find((name) => !SCORE_OPTIONS.includes(name));
  if (foreign !== undefined) return `unknown option ${foreign}`;
  if (!WHOLE.test(options['--parallel'] ?? DEFAULT_PARALLEL)) return '--parallel needs a whole number above 0';
  return storedProblem(options) ?? runProblem(options);
}

const newRunOf = (options: Options): Omit<NewRunArgs, 'json' | 'parallel'> => ({
  mode: 'run',
  agent: options['--agent'] === 'claude' ? 'claude' : 'copilot',
  model: options['--model'] ?? '',
  effort: options['--effort'],
  only: namesIn(options['--only']),
});

function argsOf({ options, json }: Words): ScoreArgs {
  const files = { json, set: options['--set'], config: options['--config'] };
  const parallel = Number(options['--parallel'] ?? DEFAULT_PARALLEL);
  const [stored] = givenIn(options);
  if (stored === undefined) return { ...files, ...newRunOf(options), parallel };
  const result = options[stored] ?? '';
  if (stored === '--continue') return { ...files, mode: 'continue', result, parallel };
  return { ...files, mode: stored === '--jev' ? 'jev' : 'rescore', result };
}

export function scoreOf(words: Words): IssueArgs {
  const problem = problemOf(words);
  return problem === undefined ? { kind: 'score', args: argsOf(words) } : usage(problem);
}
