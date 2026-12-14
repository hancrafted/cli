import { canonical } from './canonical.pure.ts';
import { dependencyName, isDevDependency } from './devdeps.pure.ts';
import { unifiedDiff } from './diff.pure.ts';
import { forcedFileText } from './edits.pure.ts';
import { SKILLS_FOLDER } from './tree.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { Report } from './report.types.ts';

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

type TextOf = (path: string) => string | undefined;

function sides(entry: Entry, entries: readonly Entry[], textOf: TextOf): readonly [string, string] {
  const { part, current } = entry;
  if (!('text' in part.shipped)) return [current ?? '', ''];
  if (part.locator.kind !== 'file') return [current ?? '', canonical(part.locator, part.shipped.text)];
  const before = textOf(part.locator.path);
  return [before ?? '', forcedFileText(entry, entries, before) ?? ''];
}

function diffOf(entry: Entry, entries: readonly Entry[], textOf: TextOf): string[] {
  const [from, to] = sides(entry, entries, textOf);
  return ['    --- current', '    +++ shipped', ...unifiedDiff(from, to).map((line) => `    ${line}`)];
}

const retiredDependency = ({ part }: Entry): string[] => {
  if ('text' in part.shipped || !isDevDependency(part)) return [];
  const name = dependencyName(part);
  return [`no longer shipped: ${name}; remove with \`npm uninstall ${name}\``];
};

function leftLines(entry: Entry): string[] {
  const { part, current, recorded } = entry;
  if (recorded?.policy === 'kept') return [`kept ${part.key}`];
  const removed = recorded?.policy === 'union' && current === undefined && 'text' in part.shipped;
  return removed ? [`kept removed ${part.key}`] : retiredDependency(entry);
}

const installedNote = ({ part, current }: Entry): string[] =>
  part.locator.kind === 'skill' && 'text' in part.shipped && current === canonical(part.locator, part.shipped.text)
    ? [`    the installed folder ${SKILLS_FOLDER}/${part.locator.name} differs from what the install wrote`]
    : [];

function linesOf(entry: Entry, entries: readonly Entry[], textOf: TextOf): string[] {
  const { decision, part } = entry;
  if (decision.do === 'conflict') {
    return [`conflict ${decision.why} ${part.key}`, ...installedNote(entry), ...diffOf(entry, entries, textOf)];
  }
  if (decision.do === 'offer') return [`offer ${part.key}`, ...diffOf(entry, entries, textOf)];
  if (decision.do === 'leave') return leftLines(entry);
  return WRITES.has(decision.do) ? [`${decision.do} ${part.key}`] : [];
}

export function report(entries: readonly Entry[], textOf: TextOf): Report {
  return {
    lines: entries.flatMap((entry) => linesOf(entry, entries, textOf)),
    changes: entries.filter(({ decision }) => WRITES.has(decision.do)).length,
    conflicts: entries.filter(({ decision }) => decision.do === 'conflict').length,
  };
}
