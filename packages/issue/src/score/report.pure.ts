import { printable } from '../command/printable.pure.ts';
import { caseRunOf, hasAnswer, jevRunOf } from './agent-run.pure.ts';
import { commonestLabels } from './commonest.pure.ts';
import { corrected, isRight, labelsOf } from './expected.pure.ts';
import { neverMissLines } from './never-miss-text.pure.ts';
import { headLines } from './report-head.pure.ts';
import type { AgentRun, Correction, Expectation, Ran, Results, ScoreCase, ScoreResult, Tally } from './score.types.ts';
import { agentSpendingOf, casesOf, isJudged, jevSpendingOf, talliesOf, unprovenOf } from './tally.pure.ts';
import type { Scored, Spending } from './tally.types.ts';

type Cost = ReturnType<typeof agentSpendingOf>;

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

function barCells(judged: boolean, { outOf, bar, met }: Tally): readonly [string, string] {
  if (bar === 0) return ['no bar', '-'];
  return [judged ? `${bar} of ${outOf}` : 'not judged', met ? 'yes' : 'no'];
}

const tallyLine = (judged: boolean, tally: Tally): string => {
  const { field, scorer, before, after, outOf } = tally;
  const cells = [printable(field), scorer, `${before} of ${outOf}`, `${after} of ${outOf}`, ...barCells(judged, tally)];
  return `| ${cells.join(' | ')} |`;
};

function commonestLine({ set, config }: Scored): string {
  const named = Object.entries(commonestLabels(set, config)).map(
    ([field, values]) => `${values.join(', ') || 'nothing'} for ${field}`,
  );
  return printable(`Always the commonest names ${named.join(' and ')} in every case.`);
}

function scoreLines(scored: Scored): readonly string[] {
  return [
    '| field | scorer | before corrections | after corrections | bar | met |',
    '| --- | --- | --- | --- | --- | --- |',
    ...talliesOf(scored).map((tally) => tallyLine(isJudged(scored), tally)),
    '',
    commonestLine(scored),
  ];
}

function counted(total: Spending['total'], runs: number): string {
  if (total === undefined) return 'not reported';
  return total.runs === runs ? `${total.sum}` : `${total.sum} (${total.runs} of ${runs} runs)`;
}

function reportedCost({ dollars, premiumRequests, runs }: Cost): string {
  const parts = [
    ...(dollars === undefined ? [] : [`${counted({ ...dollars, sum: Number(dollars.sum.toFixed(6)) }, runs)} dollars`]),
    ...(premiumRequests === undefined ? [] : [`${counted(premiumRequests, runs)} premium requests`]),
  ];
  return parts.length === 0 ? 'not reported' : parts.join(', ');
}

const computedCost = ({ computedDollars, runs }: Cost): string =>
  computedDollars === undefined
    ? 'not reported'
    : `${computedDollars.sum.toFixed(6)} dollars for the ${computedDollars.runs} of ${runs} cases with a usage, computed from 0.042 dollars per million input tokens plus 5%`;

function costLine(name: string, cost: Cost, dollars: string): string {
  const seconds =
    cost.medianMilliseconds === undefined ? 'not reported' : `${(cost.medianMilliseconds / 1_000).toFixed(1)} s`;
  const tokens = [cost.input, cost.cached, cost.output].map((total) => counted(total, cost.runs));
  return `| ${[name, ...tokens, seconds, dollars].join(' | ')} |`;
}

interface Costed {
  readonly results: Results<Ran>;
  readonly jev?: ScoreResult['jev'];
}

export function costLines({ result }: { readonly result: Costed }): readonly string[] {
  const agent = agentSpendingOf(result);
  const jev = result.jev === undefined ? undefined : jevSpendingOf(result.jev);
  return [
    '| scorer | input tokens | cached input tokens | output tokens | median duration | cost |',
    '| --- | --- | --- | --- | --- | --- |',
    costLine('agent', agent, reportedCost(agent)),
    ...(jev === undefined ? [] : [costLine('Jev', jev, computedCost(jev))]),
  ];
}

const linked = ({ id, source }: ScoreCase): string =>
  source === undefined ? `- ${printable(id)}` : `- [${printable(id)}](${printable(source.url)})`;

const expectedText = ({ must, may }: Expectation): string => {
  const also = may.filter((value) => !must.includes(value));
  const main = must.join(', ') || 'nothing';
  return printable(also.length === 0 ? main : `${main} (may also: ${also.join(', ')})`);
};

function missLines(scored: Scored, each: ScoreCase): readonly string[] {
  const run = caseRunOf(scored.result, each.id)?.agent;
  if (run?.kind !== 'proposed') return [];
  const { proposal } = run;
  const labels = labelsOf(proposal);
  return Object.keys(scored.set.bars).flatMap((field) => {
    const expected = each.expected[field];
    const named = labels[field] ?? [];
    if (expected === undefined || isRight(named, expected)) return [];
    const reasons = (proposal.fields[field] ?? []).map((choice) => choice.reason).join(' / ');
    const said = `${linked(each)} ${field}: named ${named.join(', ') || 'nothing'}, expected`;
    return [`${printable(said)} ${expectedText(expected)}. Reason: ${printable(reasons)}`];
  });
}

const problemLine = (each: ScoreCase, problems: readonly string[]): string =>
  `${linked(each)}: ${printable(problems.join('; '))}`;

const problemsOf = (run: AgentRun | undefined): readonly string[] =>
  run === undefined ? ['not run'] : 'problems' in run ? run.problems : [];

function agentLines({ result }: Scored, cases: readonly ScoreCase[], answered: boolean): readonly string[] {
  return cases
    .filter(({ id }) => hasAnswer(caseRunOf(result, id)) === answered)
    .map((each) => ({ each, problems: problemsOf(caseRunOf(result, each.id)?.agent) }))
    .filter(({ problems }) => problems.length > 0)
    .map(({ each, problems }) => problemLine(each, problems));
}

function jevLines({ result: { jev } }: Scored, cases: readonly ScoreCase[]): readonly string[] {
  if (jev === undefined) return [];
  return cases.flatMap((each) => {
    const answer = jevRunOf(jev, each.id);
    const problems = answer === undefined ? ['not asked'] : answer.problems;
    return problems === undefined ? [] : [problemLine(each, problems)];
  });
}

const correctionLine = ({ case: id, field, expected, reason, by }: Correction): string =>
  `- ${printable(id)} ${printable(field)}: expected ${expectedText(expected)}, by ${printable(by)}: ${printable(reason)}`;

export function reportOf(scored: Scored): string {
  const cases = corrected(casesOf(scored), scored.corrections);
  return [
    ...headLines(scored),
    ...section('Scores', scoreLines(scored)),
    ...section('Never miss', neverMissLines(scored)),
    ...section('Cost', costLines(scored)),
    ...section(
      'Misses of the agent',
      cases.flatMap((each) => missLines(scored, each)),
    ),
    ...section('Cases with a refused answer of the agent', agentLines(scored, cases, true)),
    ...section('Cases without an answer of the agent', agentLines(scored, cases, false)),
    ...section('Cases without labels of Jev', jevLines(scored, cases)),
    ...section('Corrections', scored.corrections.map(correctionLine)),
    ...section(
      'Unproven, no case expects them',
      unprovenOf(scored, scored.config).map((each) => `- ${printable(each)}`),
    ),
    '',
  ].join('\n');
}
