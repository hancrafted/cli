import type { RefusalLog, RefusalRow, RowMark, RowStart } from './check-workshop.types.ts';
import { startCompanion } from './companion-process.impure.ts';
import { isUnbroken, rowMarkIn, rowNumberIn, sinceStartOfRow } from './refusal-row.pure.ts';

const PAUSE_MILLISECONDS = 2;

const ROW_PROGRAM = `
const { closeSync, openSync, writeSync } = require('node:fs');
const [folder, pause] = process.argv.slice(-2);
const clock = new Int32Array(new SharedArrayBuffer(4));
for (let number = 0; ; number += 1) {
  writeSync(1, number + ' ' + Math.floor(performance.now()) + '\\n');
  try {
    closeSync(openSync(folder + '/' + number, 'wx'));
  } catch {}
  Atomics.wait(clock, 0, 0, Number(pause));
}
`;

interface Watched {
  readonly marks: RowMark[];
  readonly seen: Set<number>;
}

export const rowArguments = (folder: string): string[] => ['-e', ROW_PROGRAM, folder, String(PAUSE_MILLISECONDS)];

// decision: docs/decision-records/0004-how-a-check-is-trusted.md
export function openRefusalRow(log: RefusalLog, { tag, ...start }: RowStart): RefusalRow {
  const watches = new Set<Watched>();
  let rowStartedAt = Number.POSITIVE_INFINITY;
  const row = startCompanion({
    ...start,
    onLine(line) {
      const mark = rowMarkIn(line);
      if (mark === undefined) return;
      rowStartedAt = Math.min(rowStartedAt, performance.now() - mark.time);
      for (const { marks } of watches) marks.push(mark);
    },
  });
  log.follow((message) => {
    const number = rowNumberIn(message, { pid: row.pid, tag });
    if (number !== undefined) for (const { seen } of watches) seen.add(number);
  });
  return {
    isRunning: () => row.isRunning(),
    complaint: () => row.complaint(),
    close: () => row.end(),
    watch() {
      const watched: Watched = { marks: [], seen: new Set() };
      watches.add(watched);
      return {
        isUnbroken: (span) => isUnbroken(watched, sinceStartOfRow(span, rowStartedAt)),
        stop: () => void watches.delete(watched),
      };
    },
  };
}
