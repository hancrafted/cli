import { canonical } from './canonical.pure.ts';
import { dependencyName, isDevDependency } from './devdeps.pure.ts';
import { unifiedDiff } from './diff.pure.ts';
import { forcedFileText } from './edits.pure.ts';
import type { Entry } from './reconcile.types.ts';
import type { CommandName, Report } from './report.types.ts';
import type { FolderConflict } from './skill-install.types.ts';
import { reshapedLine } from './reshaped.pure.ts';

const WRITES: ReadonlySet<string> = new Set(['create', 'replace', 'delete']);

type TextOf = (path: string) => string | undefined;

interface Reporting {
  readonly entries: readonly Entry[];
  readonly textOf: TextOf;
  readonly command: CommandName;
}

function sides(entry: Entry, entries: readonly Entry[], textOf: TextOf): readonly [string, string] {
  const { part, current } = entry;
  if (!('text' in part.shipped)) return [current ?? '', ''];
  if (part.locator.kind !== 'file') return [current ?? '', canonical(part.locator, part.shipped.text)];
  const before = textOf(part.locator.path);
  return [before ?? '', forcedFileText(entry, entries, before) ?? ''];
}

export function diffOf(entry: Entry, entries: readonly Entry[], textOf: TextOf): string[] {
  const [from, to] = sides(entry, entries, textOf);
  return ['    --- current', '    +++ shipped', ...unifiedDiff(from, to).map((line) => `    ${line}`)];
}

const retiredDependency = ({ part }: Entry): string[] => {
  if ('text' in part.shipped || !isDevDependency(part)) return [];
  const name = dependencyName(part);
  return [`no longer shipped: ${name}; if nothing else uses it, remove with \`npm uninstall ${name}\``];
};

function leftLines(entry: Entry): string[] {
  const { part, current, recorded } = entry;
  if (recorded?.policy === 'kept') return [`kept ${part.key}`];
  const removed = recorded?.policy === 'union' && current === undefined && 'text' in part.shipped;
  return removed ? [`kept removed ${part.key}`] : retiredDependency(entry);
}

function linesOf(entry: Entry, { entries, textOf, command }: Reporting): string[] {
  const { decision, part } = entry;
  if (decision.do === 'conflict') {
    const shown =
      entry.reshaped === undefined ? diffOf(entry, entries, textOf) : [`    ${reshapedLine(entry.reshaped, command)}`];
    return [`conflict ${decision.why} ${part.key}`, ...shown];
  }
  if (decision.do === 'offer') return [`offer ${part.key}`, ...diffOf(entry, entries, textOf)];
  if (decision.do === 'leave') return leftLines(entry);
  return WRITES.has(decision.do) ? [`${decision.do} ${part.key}`] : [];
}

export function report(entries: readonly Entry[], textOf: TextOf, command: CommandName = 'update'): Report {
  return {
    lines: entries.flatMap((entry) => linesOf(entry, { entries, textOf, command })),
    changes: entries.filter(({ decision }) => WRITES.has(decision.do)).length,
    conflicts: entries.filter(({ decision }) => decision.do === 'conflict').length,
  };
}

export function folderLines({ path, replacedBy }: FolderConflict): string[] {
  const effect =
    replacedBy === 'pinned' ? 'put back the version skills-lock.json pins' : 'delete it to put a link there';
  return [`conflict edited folder:${path}`, `    the skills install would ${effect}; --force=${path} takes it`];
}
