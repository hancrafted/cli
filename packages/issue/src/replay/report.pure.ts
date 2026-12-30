import type { MachineNames } from '@hancrafted/kernel';
import { printable } from '../command/printable.pure.ts';
import { costLines } from '../score/report.pure.ts';
import { codeSpan } from '../triage/safe-text.pure.ts';
import { barsOf, bugRunsOf, holdingOnOld, storedRuns } from './bars.pure.ts';
import type { Bar, Holding, ReplayScored, StoredRun } from './bars.types.ts';
import { NOT_PREPARED } from './grade.pure.ts';
import { linkOf, scriptLines } from './report-blocks.pure.ts';
import { replayHeadLines } from './report-head.pure.ts';
import { goneWithoutResult, newCodeLines, notGradedLines, wrongLines } from './report-scripts.pure.ts';
import { wouldHave } from './would-have.pure.ts';

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

function seenText({ set }: ReplayScored): string {
  const bugs = set.cases.filter(({ bug }) => bug);
  const seen = bugs.filter((each) => each.seen).length;
  return seen === 0 ? '' : `, ${seen} of ${bugs.length} bugs were seen while the prompt was developed`;
}

function measuredText({ measured, outOf, beside }: Bar): string {
  if (beside === undefined) return `${measured} of ${outOf}`;
  const { notGraded, unusable, refused, withoutCheck } = beside;
  const rest = `${notGraded} not graded, ${unusable} unusable, ${refused} refused, ${withoutCheck} without a check`;
  return `${measured} of ${outOf} judged, ${rest}`;
}

function barLines(scored: ReplayScored): readonly string[] {
  const names: Readonly<Record<Bar['name'], readonly [string, string]>> = {
    bugs: [`AC-22: bugs with 3 of 3 checks right${seenText(scored)}`, 'at least'],
    unconfirmed: ['AC-23: scripts that hold on the old code and are not confirmed', 'at most'],
  };
  const rows = barsOf(scored).map((bar) => {
    const [title, limit] = names[bar.name];
    return `| ${title} | ${measuredText(bar)} | ${limit} ${bar.needs} | ${bar.met ? 'yes' : 'no'} |`;
  });
  return ['| bar | measured | needs | met |', '| --- | --- | --- | --- |', ...rows];
}

const bugLines = (scored: ReplayScored): readonly string[] =>
  bugRunsOf(scored).map(({ case: { id, source }, verdicts, right }) => {
    const turns = verdicts.map(({ turn, verdict }) => `${turn} ${verdict}`).join(', ');
    return `- [${printable(id)}](${printable(source.url)}): ${right ? 'right' : 'not right'} (${turns})`;
  });

function wouldHaveLines(scored: ReplayScored): readonly string[] {
  const { right, ready, bugsReady, bugs, wrongReady } = wouldHave(scored);
  return [
    `Of ${right.length} right checks for a bug on the old code, triage would have proposed ${ready} as ready. They are for ${bugsReady} of ${bugs} bugs. No bar rests on this.`,
    ...right
      .filter(({ run }) => run.conclusion !== 'ready')
      .map((stored) => `- ${linkOf(stored)}: right, but not ready: ${printable((stored.run.unmet ?? []).join(', '))}`),
    ...wrongReady.map((stored) => `- ${linkOf(stored)}: ready, although the check is not right`),
  ];
}

function holdingLines(holding: Holding, names: MachineNames): readonly string[] {
  const { kind, script, said, hash, confirmed } = holding;
  const what = `${kind === 'check' ? 'covers' : 'quotes'} ${codeSpan(said)}`;
  const by = confirmed === undefined ? '' : ` Confirmed by ${codeSpan(confirmed.by)}: ${codeSpan(confirmed.reason)}.`;
  return scriptLines(script, `${linkOf(holding)}: the ${kind} script, which ${what}. Its hash is ${hash}.${by}`, names);
}

function holdingSections(scored: ReplayScored): readonly string[] {
  const all = holdingOnOld(scored);
  const shown = (holding: Holding): readonly string[] => holdingLines(holding, scored.names);
  const old = all.filter(({ planned }) => planned.side === 'old');
  return [
    ...section(
      'Holds on the old code, not confirmed',
      old.filter(({ confirmed }) => confirmed === undefined).flatMap(shown),
    ),
    ...section(
      'Holds on the old code, confirmed as already solved',
      old.filter(({ confirmed }) => confirmed !== undefined).flatMap(shown),
    ),
    ...section(
      'Written on the new code, holds on the old code',
      all.filter(({ planned }) => planned.side === 'new').flatMap(shown),
    ),
  ];
}

function withoutCheckLines(stored: StoredRun): readonly string[] {
  const { run } = stored;
  if (run.kind === 'answered') return [];
  if (run.kind === 'proposed') {
    const { check } = run.evidence;
    return 'none' in check ? [`- ${linkOf(stored)}: no check offered: ${codeSpan(check.none)}`] : [];
  }
  if (run.kind === 'not-started') return [`- ${linkOf(stored)}: no agent was started: ${NOT_PREPARED}`];
  const what = run.kind === 'refused' ? 'refused' : 'no answer';
  return [`- ${linkOf(stored)}: ${what}: ${codeSpan(run.problems.join('; '))}`];
}

export function replayReport(scored: ReplayScored): string {
  return [
    ...replayHeadLines(scored),
    ...section('Bars', barLines(scored)),
    ...section('Bugs', bugLines(scored)),
    ...section('What triage would have done', wouldHaveLines(scored)),
    ...section('Not graded', notGradedLines(scored)),
    ...holdingSections(scored),
    ...section('Runs on the new code', newCodeLines(scored)),
    ...section('Wrong checks', wrongLines(scored)),
    ...section('Gone scripts without a result', goneWithoutResult(scored)),
    ...section('Runs without a check', storedRuns(scored).flatMap(withoutCheckLines)),
    ...section('Cost', costLines(scored)),
    '',
  ].join('\n');
}
