import { printable } from '../command/printable.pure.ts';
import { corrected, isRight, labelsOf } from './expected.pure.ts';
import type { Correction, Expectation, ScoreCase, Tally } from './score.types.ts';
import { casesOf, isPartial, spendingOf, talliesOf, unprovenOf } from './tally.pure.ts';
import type { Scored, Spending } from './tally.types.ts';

type Cost = ReturnType<typeof spendingOf>;

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

function headLines(scored: Scored): readonly string[] {
  const { result, set } = scored;
  const have = casesOf(scored).filter((each) => result.results[each.id] !== undefined).length;
  const lines = [
    '# Triage score',
    '',
    printable(
      `Run of ${result.at}: agent ${result.agent}, model ${result.model ?? 'default'}, effort ${result.effort ?? 'default'}.`,
    ),
    printable(
      `Code at ${result.codeAt}. Set ${result.set.slice(0, 12)}, config ${result.config.slice(0, 12)}, skill ${result.skill.slice(0, 12)}.`,
    ),
  ];
  if (isPartial(scored)) {
    lines.push('', `Partial run: --only ran ${result.selected.length} of ${set.cases.length} cases. No bar is judged.`);
  }
  if (have < result.selected.length) {
    lines.push(
      '',
      `Incomplete: ${have} of ${result.selected.length} cases have a result. A case without one is wrong.`,
    );
  }
  return lines;
}

const tallyLine = (partial: boolean, { field, scorer, before, after, outOf, bar, met }: Tally): string =>
  `| ${printable(field)} | ${scorer} | ${before} of ${outOf} | ${after} of ${outOf} | ${partial ? 'not judged' : `${bar} of ${outOf}`} | ${met ? 'yes' : 'no'} |`;

function scoreLines(scored: Scored): readonly string[] {
  return [
    '| field | scorer | before corrections | after corrections | bar | met |',
    '| --- | --- | --- | --- | --- | --- |',
    ...talliesOf(scored).map((tally) => tallyLine(isPartial(scored), tally)),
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

const computedCost = ({ computedDollars }: Cost): string =>
  computedDollars === undefined
    ? 'not reported'
    : `${computedDollars.toFixed(6)} dollars, computed from 0.042 dollars per million input tokens plus 5%`;

function costLine(name: string, cost: Cost, dollars: string): string {
  const seconds =
    cost.medianMilliseconds === undefined ? 'not reported' : `${(cost.medianMilliseconds / 1_000).toFixed(1)} s`;
  const tokens = [cost.input, cost.cached, cost.output].map((total) => counted(total, cost.runs));
  return `| ${[name, ...tokens, seconds, dollars].join(' | ')} |`;
}

function costLines({ result }: Scored): readonly string[] {
  const agent = spendingOf(result, 'agent');
  const jev = spendingOf(result, 'jev');
  return [
    '| scorer | input tokens | cached input tokens | output tokens | median duration | cost |',
    '| --- | --- | --- | --- | --- | --- |',
    costLine('agent', agent, reportedCost(agent)),
    ...(result.jev ? [costLine('Jev', jev, computedCost(jev))] : []),
  ];
}

const linked = ({ id, source }: ScoreCase): string => `- [${printable(id)}](${printable(source.url)})`;

const expectedText = ({ must, may }: Expectation): string => {
  const also = may.filter((value) => !must.includes(value));
  const main = must.join(', ') || 'nothing';
  return printable(also.length === 0 ? main : `${main} (may also: ${also.join(', ')})`);
};

function missLines(scored: Scored, each: ScoreCase): readonly string[] {
  const proposal = scored.result.results[each.id]?.agent.proposal;
  if (proposal === undefined) return [];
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

function failureLines(scored: Scored, of: 'agent' | 'jev', each: ScoreCase): readonly string[] {
  const run = scored.result.results[each.id];
  if (run === undefined) return of === 'agent' ? [`${linked(each)}: not run`] : [];
  const problems = run[of]?.problems;
  return problems === undefined ? [] : [`${linked(each)}: ${printable(problems.join('; '))}`];
}

const correctionLine = ({ case: id, field, expected, reason, by }: Correction): string =>
  `- ${printable(id)} ${printable(field)}: expected ${expectedText(expected)}, by ${printable(by)}: ${printable(reason)}`;

export function reportOf(scored: Scored): string {
  const cases = corrected(casesOf(scored), scored.corrections);
  return [
    ...headLines(scored),
    ...section('Scores', scoreLines(scored)),
    ...section('Cost', costLines(scored)),
    ...section(
      'Misses of the agent',
      cases.flatMap((each) => missLines(scored, each)),
    ),
    ...section(
      'Cases without an answer of the agent',
      cases.flatMap((each) => failureLines(scored, 'agent', each)),
    ),
    ...section(
      'Cases without an answer of Jev',
      scored.result.jev ? cases.flatMap((each) => failureLines(scored, 'jev', each)) : [],
    ),
    ...section('Corrections', scored.corrections.map(correctionLine)),
    ...section(
      'Unproven, no case expects them',
      unprovenOf(scored, scored.config).map((each) => `- ${printable(each)}`),
    ),
    '',
  ].join('\n');
}
