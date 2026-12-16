import type { Entry } from '../update/reconcile.types.ts';
import { report } from '../update/report.pure.ts';

const isDetail = (line: string): boolean => line.startsWith('    ');

interface Block {
  readonly key: string;
  readonly lines: string[];
}

function blocksOf(lines: readonly string[]): Block[] {
  const blocks: Block[] = [];
  for (const line of lines) {
    if (!isDetail(line)) blocks.push({ key: line.replace(/^conflict \S+ /, ''), lines: [line] });
    else blocks.at(-1)?.lines.push(line);
  }
  return blocks.filter(({ lines: held }) => held[0]?.startsWith('conflict '));
}

export function conflictLines(entries: readonly Entry[], textOf: (path: string) => string | undefined): string[] {
  const reshaped = new Set(
    entries.filter((entry) => entry.reshaped !== undefined).map(({ part }) => part.key as string),
  );
  const shown = new Set<string>();
  return blocksOf(report(entries, textOf, 'init').lines).flatMap(({ key, lines }) => {
    const reason = lines.slice(1).join('\n');
    if (reshaped.has(key) && shown.has(reason)) return [];
    shown.add(reason);
    return lines;
  });
}
