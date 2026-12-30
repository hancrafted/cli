import { printable } from '../command/printable.pure.ts';
import { costLines } from '../score/report.pure.ts';
import { codeSpan } from '../triage/safe-text.pure.ts';
import { barsOf, bugRunsOf, holdingOnOld, storedRuns } from './bars.pure.ts';
import type { Bar, Holding, ReplayScored, StoredRun } from './bars.types.ts';
import { verdictOf } from './grade.pure.ts';
import { linkOf, resultLines, scriptLines } from './report-blocks.pure.ts';
import { headLines } from './report-head.pure.ts';

const BAR_NAMES: Readonly<Record<Bar['name'], readonly [string, string]>> = {
  bugs: ['AC-22: bugs with 3 of 3 checks right', 'at least'],
  unconfirmed: ['AC-23: scripts that hold on the old code and are not confirmed', 'at most'],
};

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

function barLines(scored: ReplayScored): readonly string[] {
  const rows = barsOf(scored).map(({ name, measured, needs, outOf, met }) => {
    const [title, limit] = BAR_NAMES[name];
    return `| ${title} | ${measured} of ${outOf} | ${limit} ${needs} | ${met ? 'yes' : 'no'} |`;
  });
  return ['| bar | measured | needs | met |', '| --- | --- | --- | --- |', ...rows];
}

const bugLines = (scored: ReplayScored): readonly string[] =>
  bugRunsOf(scored).map(({ case: { id, source }, verdicts, right }) => {
    const turns = verdicts.map(({ turn, verdict }) => `${turn} ${verdict}`).join(', ');
    return `- [${printable(id)}](${printable(source.url)}): ${right ? 'right' : 'not right'} (${turns})`;
  });

function holdingLines(holding: Holding): readonly string[] {
  const { run, kind, confirmed } = holding;
  const offered = kind === 'check' ? run.check : run.gone;
  if (offered === undefined) return [];
  const said = 'covers' in offered ? `covers ${codeSpan(offered.covers)}` : `quotes ${codeSpan(offered.quote)}`;
  const by = confirmed === undefined ? '' : ` Confirmed by ${codeSpan(confirmed.by)}: ${codeSpan(confirmed.reason)}.`;
  return scriptLines(offered.script, `${linkOf(holding)}: the ${kind} script, which ${said}.${by}`);
}

function holdingSections(scored: ReplayScored): readonly string[] {
  const all = holdingOnOld(scored);
  const old = all.filter(({ planned }) => planned.side === 'old');
  return [
    ...section(
      'Holds on the old code, not confirmed',
      old.filter(({ confirmed }) => confirmed === undefined).flatMap(holdingLines),
    ),
    ...section(
      'Holds on the old code, confirmed as already solved',
      old.filter(({ confirmed }) => confirmed !== undefined).flatMap(holdingLines),
    ),
    ...section(
      'Written on the new code, holds on the old code',
      all.filter(({ planned }) => planned.side === 'new').flatMap(holdingLines),
    ),
  ];
}

function newCodeLines(scored: ReplayScored): readonly string[] {
  const written = storedRuns(scored).flatMap(({ planned, run }) =>
    planned.side === 'new' && run.check !== undefined ? [run.check] : [],
  );
  const green = written.filter((check) => verdictOf(check) === 'right').length;
  return [`Of ${written.length} checks written on the new code, ${green} are green there and red on the old code.`];
}

function wrongLines(stored: StoredRun): readonly string[] {
  const { check } = stored.run;
  const verdict = verdictOf(check);
  if (check === undefined || verdict === 'right') return [];
  return [
    ...scriptLines(check.script, `${linkOf(stored)}: ${verdict}. Covers ${codeSpan(check.covers)}.`),
    ...resultLines('old', check.old),
    ...resultLines('new', check.new),
    '',
  ];
}

function withoutCheckLines(stored: StoredRun): readonly string[] {
  const { run } = stored;
  if (run.kind === 'proposed') {
    return run.none === undefined ? [] : [`- ${linkOf(stored)}: no check offered: ${codeSpan(run.none)}`];
  }
  const what = run.kind === 'refused' ? 'refused' : 'no answer';
  return [`- ${linkOf(stored)}: ${what}: ${codeSpan(run.problems.join('; '))}`];
}

export function replayReport(scored: ReplayScored): string {
  const runs = storedRuns(scored);
  return [
    ...headLines(scored),
    ...section('Bars', barLines(scored)),
    ...section('Bugs', bugLines(scored)),
    ...holdingSections(scored),
    ...section('Runs on the new code', newCodeLines(scored)),
    ...section('Wrong checks', runs.flatMap(wrongLines)),
    ...section('Runs without a check', runs.flatMap(withoutCheckLines)),
    ...section('Cost', costLines(scored)),
    '',
  ].join('\n');
}
