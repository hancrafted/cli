import type { AgentUsage } from '@hancrafted/kernel';
import type { Unreadable } from '../record/decision.types.ts';
import type { DecisionSummary, NewestRun, TicketSummary } from '../record/summary.types.ts';
import type { BarConfig } from '../config/config.types.ts';
import type { Version } from '../record/verdict.types.ts';
import { fallenBack, isKnownModel } from '../standing/standing-of.pure.ts';
import type { Standing, Standings } from '../standing/standing.types.ts';
import { printable } from './printable.pure.ts';

interface Given {
  readonly tickets: readonly TicketSummary[];
  readonly unreadable: readonly Unreadable[];
  readonly offline: boolean;
  readonly version: Version;
  readonly standings: Standings;
}

const tokens = (usage: AgentUsage | null): string => {
  if (usage?.inputTokens === undefined && usage?.outputTokens === undefined) return 'not reported';
  return `${usage.inputTokens ?? '?'} in, ${usage.outputTokens ?? '?'} out`;
};

const proposalLine = (proposal: DecisionSummary['proposal']): string =>
  Object.entries(proposal)
    .map(([field, values]) => `${field} ${values.length === 0 ? 'none applies' : values.join(' and ')}`)
    .join('; ');

const verdictLine = ({ verdicts, why }: Pick<DecisionSummary, 'verdicts' | 'why'>): string => {
  const each = Object.entries(verdicts).map(([part, verdict]) => {
    const reason = why[part];
    return reason === undefined ? `${part} ${verdict}` : `${part} ${verdict} (${reason})`;
  });
  return each.length === 0 ? 'none' : each.join(', ');
};

const labelLine = (labels: TicketSummary['labels']): string => {
  if (labels === null) return 'unknown';
  return labels.length === 0 ? 'none' : labels.join(', ');
};

const costLines = ({ usage, milliseconds }: Pick<NewestRun, 'usage' | 'milliseconds'>): readonly string[] => [
  `  tokens: ${tokens(usage)}`,
  `  duration: ${milliseconds === null ? 'unknown' : `${(milliseconds / 1000).toFixed(1)} s`}`,
];

function evidenceLine(evidence: DecisionSummary['evidence']): string {
  if (evidence === null) return 'none';
  const code = evidence.exitCode === null ? '' : ` with exit code ${evidence.exitCode}`;
  const gone = evidence.gone === 'none' ? '' : `, gone script ${evidence.gone}`;
  return `check ${evidence.check}${code}${gone}, proposes ${evidence.state}`;
}

const decisionLines = (decision: DecisionSummary): readonly string[] => [
  `  proposal: ${proposalLine(decision.proposal)}`,
  `  evidence: ${evidenceLine(decision.evidence)}`,
  ...(decision.evidence?.unmet ?? []).map((unmet) => `  not ready: ${unmet}`),
  ...costLines(decision),
  `  verdicts: ${verdictLine(decision)}`,
];

function newestDecisionLines(summary: TicketSummary): readonly string[] {
  const newest = summary.decisions.at(-1);
  if (newest === undefined) return [...costLines(summary), '  proposal: none'];
  if (newest.id === summary.id) return decisionLines(newest);
  return [...costLines(summary), `  newest proposal: ${newest.kind} at ${newest.time}`, ...decisionLines(newest)];
}

const ticketLines = (summary: TicketSummary): readonly string[] =>
  [
    `Ticket ${summary.ticket}: ${summary.kind} at ${summary.time}`,
    ...summary.reasons.map((reason) => `  reason: ${reason}`),
    `  labels: ${labelLine(summary.labels)}`,
    ...(summary.unknownLabels.length === 0
      ? []
      : [`  unknown whether triage set it: ${summary.unknownLabels.join(', ')}`]),
    ...newestDecisionLines(summary),
    ...summary.unfinishedMoves.map(
      (move) => `  move to ${move.state} at ${move.time} without a decision: ${verdictLine(move)}`,
    ),
    ...summary.overruled.map((what) => `  overruled: ${what}`),
    ...(summary.lookAt ? ['  look at this one: every fifth ticket that triage made ready by itself is named'] : []),
  ].map(printable);

function barLine({ score, confirmed, keeps }: BarConfig): string {
  const parts = [
    score === undefined ? undefined : `the ${score === 'labels' ? 'label' : 'check'} score of this version`,
    confirmed === undefined ? undefined : `${confirmed} tickets confirmed in a row`,
    keeps === undefined ? undefined : `at most ${keeps.of - keeps.least} of the last ${keeps.of} overruled`,
  ];
  return parts.filter((each) => each !== undefined).join(', and ');
}

function headLine({ part, configured, now, why }: Standing): readonly string[] {
  if (configured === 1)
    return [`${part} is on step 1, as the config says`, ...why.map((reason) => `  note: ${reason}`)];
  if (now === 2) return [`${part} is on step 2`];
  return [`${part} behaves as on step 1, because ${why.join('; and ')}`];
}

function standingLines(standing: Standing): readonly string[] {
  const { bar, score, confirmed, overruled, since = '' } = standing;
  const needed = bar?.confirmed;
  const row = confirmed === 'unknown' ? 'unknown' : `${confirmed} of ${needed} in a row`;
  return [
    ...headLine(standing),
    ...(bar === null ? [] : [`  bar: ${barLine(bar)}`]),
    ...(score === null ? [] : [`  ${score}`]),
    ...(confirmed === null ? [] : [`  confirmed: ${row}`]),
    ...overruled.map(
      ({ field, overruled: count, of, allowed }) =>
        `  overruled since ${since}${field === undefined ? '' : `, ${field}`}: ${count} of ${of}, at most ${allowed}`,
    ),
  ];
}

function stepLines({ version, standings }: Given): readonly string[] {
  const model = isKnownModel(version.model) ? `the model ${version.model}` : 'an unknown model';
  const effort = version.effort === null ? 'the default effort' : `the effort ${version.effort}`;
  return [
    `The steps are judged for ${version.agent}, ${model} and ${effort}.`,
    ...Object.values(standings).flatMap(standingLines),
    '',
  ].map(printable);
}

export function summaryText(given: Given): string {
  const { tickets, unreadable, offline } = given;
  const lines = [
    ...(offline ? ['The tracker was not read, so verdicts are unknown.', ''] : []),
    ...stepLines(given),
    ...tickets.flatMap((summary) => [...ticketLines(summary), '']),
    ...unreadable.map(({ file, problem }) => printable(`Unreadable record ${file}: ${problem}`)),
    ...(tickets.length === 0 ? ['No decision is recorded.'] : []),
  ];
  return `${lines.join('\n').trimEnd()}\n`;
}

const printableValue = (_key: string, value: unknown): unknown =>
  typeof value === 'string' ? printable(value) : value;

export function summaryJson({ tickets, unreadable, offline, version, standings }: Given): string {
  const parts = Object.values(standings);
  const held = fallenBack(standings);
  return `${JSON.stringify({ offline, version, parts, held, tickets, unreadable }, printableValue)}\n`;
}
