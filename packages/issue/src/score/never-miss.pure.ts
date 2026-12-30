import type { Choice } from '../triage/proposal.types.ts';
import { caseRunOf, notRunIn } from './agent-run.pure.ts';
import { corrected } from './expected.pure.ts';
import { keywordLabels } from './keyword.pure.ts';
import type { Caught, CountedMisses, Removed, Wrong } from './never-miss.types.ts';
import type { ScoreCase } from './score.types.ts';
import { casesOf, isJudged } from './tally.pure.ts';
import type { Scored } from './tally.types.ts';

interface Watched {
  readonly field: string;
  readonly value: string;
}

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

function countedIn({ value }: Watched, said: readonly Wrong[]): CountedMisses {
  const wanted = said.filter(({ expected }) => expected.includes(value));
  const missed = wanted.filter(({ named }) => !named.includes(value));
  const falseAlarms = said.filter(({ expected, named }) => !expected.includes(value) && named.includes(value));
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

function notRunFor(scored: Scored, { field, value }: Watched): readonly string[] {
  const { set, result, corrections } = scored;
  const wanted = [...set.cases, ...corrected(set.cases, corrections)].filter((each) =>
    each.expected[field]?.must.includes(value),
  );
  return notRunIn(result, set).filter((id) => wanted.some((each) => each.id === id));
}

function caughtBy(scored: Scored, watched: Watched, scorer: Caught['scorer']): Caught {
  const { field } = watched;
  const saidBy = scorer === 'agent' ? agentSaid : keywordSaid;
  const counted = (cases: readonly ScoreCase[]): CountedMisses =>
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
  const removed = removedFrom(scored, field, counts);
  return { ...watched, scorer, ...counts, removed, notRun: notRunFor(scored, watched), met };
}

export const caughtOf = (scored: Scored): readonly Caught[] =>
  Object.entries(scored.neverMiss ?? {}).flatMap(([field, values]) =>
    [...new Set(values)].flatMap((value) =>
      (['agent', 'keyword rule'] as const).map((scorer) => caughtBy(scored, { field, value }, scorer)),
    ),
  );

export const neverMissMet = (caught: readonly Caught[]): boolean =>
  caught.filter(({ scorer }) => scorer === 'agent').every(({ met }) => met);
