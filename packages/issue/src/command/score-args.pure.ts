import type { IssueArgs, ScoreArgs, TriageAgent, Words } from './args.types.ts';

export const SCORE_USAGE =
  'usage: hancrafted issue score labels [--set <folder>] [--config <file>] [--agent copilot|claude] [--model <name>] [--effort <level>] [--parallel <n>] [--only <case,...>] [--jev] [--rescore <result>] [--json]';

export const SCORE_OPTIONS: readonly string[] = [
  '--set',
  '--config',
  '--agent',
  '--model',
  '--effort',
  '--parallel',
  '--only',
  '--rescore',
];

const STARTS_A_RUN = ['--agent', '--model', '--effort', '--parallel', '--only'];

const WHOLE = /^[1-9][0-9]*$/;

const AGENTS: readonly TriageAgent[] = ['copilot', 'claude'];

const usage = (reason: string): IssueArgs => ({ kind: 'usage', reason });

function problemOf({ positionals, options, jev }: Words): string | undefined {
  if (positionals.join(' ') !== 'score labels') return 'score takes one word: labels';
  const foreign = Object.keys(options).find((name) => !SCORE_OPTIONS.includes(name));
  if (foreign !== undefined) return `unknown option ${foreign}`;
  if (!WHOLE.test(options['--parallel'] ?? '4')) return '--parallel needs a whole number above 0';
  return rescoreProblem(options, jev);
}

function rescoreProblem(options: Words['options'], jev: boolean): string | undefined {
  const starts = jev || STARTS_A_RUN.some((name) => Object.hasOwn(options, name));
  if (!starts || options['--rescore'] === undefined) return undefined;
  return '--rescore starts no run, so it takes no option of a run';
}

export function scoreOf(words: Words): IssueArgs {
  const problem = problemOf(words);
  if (problem !== undefined) return usage(problem);
  const { options, json, jev } = words;
  const agent = AGENTS.find((each) => each === (options['--agent'] ?? 'copilot'));
  if (agent === undefined) return usage(`only copilot and claude run isolated, not ${options['--agent']}`);
  const args: ScoreArgs = {
    agent,
    json,
    jev,
    parallel: Number(options['--parallel'] ?? '4'),
    set: options['--set'],
    config: options['--config'],
    model: options['--model'],
    effort: options['--effort'],
    only: options['--only']?.split(',').filter((id) => id !== ''),
    rescore: options['--rescore'],
  };
  return { kind: 'score', args };
}
