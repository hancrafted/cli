import { canonical } from './canonical.pure.ts';
import { unifiedDiff } from './diff.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Report } from './report.types.ts';

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

function diffOf({ part, current }: Entry): string[] {
  const shipped = 'text' in part.shipped ? canonical(part.locator, part.shipped.text) : '';
  return ['    --- current', '    +++ shipped', ...unifiedDiff(current ?? '', shipped).map((line) => `    ${line}`)];
}

function linesOf(entry: Entry): string[] {
  const { decision, part, recorded } = entry;
  if (decision.do === 'conflict') return [`conflict ${decision.why} ${part.key}`, ...diffOf(entry)];
  if (decision.do === 'offer') return [`offer ${part.key}`, ...diffOf(entry)];
  if (decision.do === 'leave') return recorded?.policy === 'kept' ? [`kept ${part.key}`] : [];
  return WRITES.has(decision.do) ? [`${decision.do} ${part.key}`] : [];
}

export function report(entries: readonly Entry[]): Report {
  return {
    lines: entries.flatMap(linesOf),
    changes: entries.filter(({ decision }) => WRITES.has(decision.do)).length,
    conflicts: entries.filter(({ decision }) => decision.do === 'conflict').length,
  };
}
