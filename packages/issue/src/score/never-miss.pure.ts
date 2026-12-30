import type { Choice } from '../triage/proposal.types.ts';
import { corrected } from './expected.pure.ts';
import { keywordLabels } from './keyword.pure.ts';
import type { Caught, Wrong } from './never-miss.types.ts';
import type { ScoreCase } from './score.types.ts';
import { casesOf, isJudged } from './tally.pure.ts';
import type { Scored } from './tally.types.ts';

interface Watched {
  readonly field: string;
  readonly values: readonly string[];
}

const holds = ({ values }: Watched, named: readonly string[]): boolean => named.some((each) => values.includes(each));

type Said = Pick<Wrong, 'named' | 'reason' | 'quote' | 'problem'>;

const NOTHING_SAID: Said = { named: [], reason: '', quote: '' };

const choicesSaid = (choices: readonly Choice[]): Said => ({
  named: choices.map((choice) => choice.value),
  reason: choices.map((choice) => choice.reason).join(' / '),
  quote: choices.map((choice) => choice.quote).join(' / '),
});

function keywordSaid({ config, set }: Scored, field: string, { ticket }: ScoreCase): Said {
  return { named: keywordLabels(ticket, config.fields, set.keywords)[field] ?? [], reason: '', quote: '' };
}

function agentSaid(scored: Scored, field: string, each: ScoreCase): Said {
  const run = scored.result.results[each.id]?.agent;
  if (run?.kind !== 'proposed') return { ...NOTHING_SAID, problem: run?.problems.join('; ') ?? 'not run' };
  return choicesSaid(run.proposal.fields[field] ?? []);
}

function caughtBy(scored: Scored, watched: Watched, scorer: Caught['scorer']): Caught {
  const { field } = watched;
  const said: readonly Wrong[] = corrected(casesOf(scored), scored.corrections).map((each) => ({
    id: each.id,
    expected: each.expected[field]?.must ?? [],
    ...(scorer === 'agent' ? agentSaid : keywordSaid)(scored, field, each),
  }));
  const wanted = said.filter((each) => holds(watched, each.expected));
  const missed = wanted.filter((each) => !holds(watched, each.named));
  const falseAlarms = said.filter((each) => !holds(watched, each.expected) && holds(watched, each.named));
  const met = isJudged(scored) && wanted.length > 0 && missed.length === 0;
  return { ...watched, scorer, caught: wanted.length - missed.length, outOf: wanted.length, missed, falseAlarms, met };
}

export const caughtOf = (scored: Scored): readonly Caught[] =>
  Object.entries(scored.neverMiss ?? {}).flatMap(([field, values]) =>
    (['agent', 'keyword rule'] as const).map((scorer) => caughtBy(scored, { field, values }, scorer)),
  );

export const neverMissMet = (caught: readonly Caught[]): boolean =>
  caught.filter(({ scorer }) => scorer === 'agent').every(({ met }) => met);
