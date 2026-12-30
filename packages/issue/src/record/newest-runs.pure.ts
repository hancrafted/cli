import type { Decision, Intent, Records } from './decision.types.ts';
import type { NewestRun } from './summary.types.ts';

const UNFINISHED = 'the run did not record what it wrote';

const recorded = ({ id, ticket, time, kind, reasons, written, usage, milliseconds }: Decision): NewestRun => ({
  ...{ id, ticket, time, kind, reasons, written, milliseconds },
  usage: usage ?? null,
});

const unfinished = ({ id, ticket, time }: Intent): NewestRun => ({
  ...{ id, ticket, time, kind: 'unfinished', reasons: [UNFINISHED] },
  ...{ written: { labels: 'unknown' }, usage: null, milliseconds: null },
});

export function newestRuns({ decisions, intents }: Records, since: number): readonly NewestRun[] {
  const finished = new Set(decisions.map(({ id }) => id));
  const runs = [...decisions.map(recorded), ...intents.filter(({ id }) => !finished.has(id)).map(unfinished)];
  const byTime = runs.sort((left, right) => Date.parse(left.time) - Date.parse(right.time));
  const newest = new Map(byTime.map((run) => [run.ticket, run]));
  return [...newest.values()]
    .filter(({ time }) => Date.parse(time) >= since)
    .sort((left, right) => Number(left.ticket) - Number(right.ticket));
}
