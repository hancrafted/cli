import type { Choice } from '../triage/proposal.types.ts';
import { caseRunOf } from './agent-run.pure.ts';
import { corrected } from './expected.pure.ts';
import { keywordLabels } from './keyword.pure.ts';
import type { Caught, Counted, Removed, Wrong } from './never-miss.types.ts';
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
  const run = caseRunOf(scored.result, each.id)?.agent;
  if (run?.kind !== 'proposed') return { ...NOTHING_SAID, problem: run?.problems.join('; ') ?? 'not run' };
  return choicesSaid(run.proposal.fields[field] ?? []);
}

function countedIn(watched: Watched, said: readonly Wrong[]): Counted {
  const wanted = said.filter((each) => holds(watched, each.expected));
  const missed = wanted.filter((each) => !holds(watched, each.named));
  const falseAlarms = said.filter((each) => !holds(watched, each.expected) && holds(watched, each.named));
  return { caught: wanted.length - missed.length, outOf: wanted.length, missed, falseAlarms };
}

function removedFrom(scored: Scored, field: string, { before, after }: Pick<Caught, 'before' | 'after'>) {
  const stillMissed = new Set(after.missed.map(({ id }) => id));
  return before.missed
    .filter(({ id }) => !stillMissed.has(id))
    .flatMap((wrong): readonly Removed[] =>
      scored.corrections
        .filter((correction) => correction.case === wrong.id && correction.field === field)
        .map(({ reason, by }) => ({ ...wrong, correction: { reason, by } })),
    );
}

function caughtBy(scored: Scored, watched: Watched, scorer: Caught['scorer']): Caught {
  const { field } = watched;
  const saidBy = scorer === 'agent' ? agentSaid : keywordSaid;
  const counted = (cases: readonly ScoreCase[]): Counted =>
    countedIn(
      watched,
      cases.map((each) => ({
        id: each.id,
        expected: each.expected[field]?.must ?? [],
        ...saidBy(scored, field, each),
      })),
    );
  const cases = casesOf(scored);
  const counts = { before: counted(cases), after: counted(corrected(cases, scored.corrections)) };
  const { outOf, missed } = counts.after;
  const met = isJudged(scored) && outOf > 0 && missed.length === 0;
  return { ...watched, scorer, ...counts, removed: removedFrom(scored, field, counts), met };
}

export const caughtOf = (scored: Scored): readonly Caught[] =>
  Object.entries(scored.neverMiss ?? {}).flatMap(([field, values]) =>
    (['agent', 'keyword rule'] as const).map((scorer) => caughtBy(scored, { field, values }, scorer)),
  );

export const neverMissMet = (caught: readonly Caught[]): boolean =>
  caught.filter(({ scorer }) => scorer === 'agent').every(({ met }) => met);
