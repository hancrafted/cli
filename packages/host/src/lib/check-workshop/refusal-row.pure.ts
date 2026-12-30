import type { RowMark, RowSight, Span } from './check-workshop.types.ts';

export const ROW_SLACK_MILLISECONDS = 300;

const LONGEST_PAUSE_MILLISECONDS = 50;

export const ROW_LEAD_MILLISECONDS = ROW_SLACK_MILLISECONDS + LONGEST_PAUSE_MILLISECONDS;

const MARK = /^(\d+) (\d+)$/;

const ROW_REFUSAL = /^Sandbox: .+?\((\d+)\) deny\(\d+\) file-write-create \/.*\/(\d+)\n(\S+)$/;

export const rowProfile = (tag: string): string =>
  `(version 1)\n(allow default)\n(deny network*)\n(deny file-write* (with message "${tag}"))\n`;

export function rowMarkIn(line: string): RowMark | undefined {
  const [, number, time] = MARK.exec(line) ?? [];
  return number === undefined || time === undefined ? undefined : { number: Number(number), time: Number(time) };
}

export function rowNumberIn(
  message: string,
  source: { readonly pid: number | undefined; readonly tag: string },
): number | undefined {
  const [, pid, number, tag] = ROW_REFUSAL.exec(message) ?? [];
  return Number(pid) === source.pid && tag === source.tag ? Number(number) : undefined;
}

export const sinceStartOfRow = ({ from, to }: Span, startedAt: number): Span => ({
  from: from - startedAt,
  to: to - startedAt,
});

function follows(mark: RowMark, before: RowMark | undefined): boolean {
  if (before === undefined) return true;
  const pause = mark.time - before.time;
  return mark.number === before.number + 1 && pause >= 0 && pause <= LONGEST_PAUSE_MILLISECONDS;
}

export function isUnbroken({ marks, seen }: RowSight, { from, to }: Span): boolean {
  const first = marks.findIndex(({ time }) => time > from) - 1;
  const last = marks.findIndex(({ time }) => time >= to);
  const latest = marks.at(-1)?.number ?? -1;
  if (first < 0 || last <= first || [...seen].some((number) => number > latest)) return false;
  const stretch = marks.slice(first, last + 1);
  return stretch.every((mark, index) => seen.has(mark.number) && follows(mark, stretch[index - 1]));
}
