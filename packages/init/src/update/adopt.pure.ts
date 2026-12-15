import { canonical } from './canonical.pure.ts';
import type { Digester } from './digest.types.ts';
import type { AdoptReport, Fit, Fitted } from './adopt.types.ts';
import { pathOf } from './locator.pure.ts';
import type { Part } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { diffOf } from './report.pure.ts';
import { agentPath, folderPath } from './skill-folder.pure.ts';
import type { FolderConflict } from './skill-install.types.ts';

export function fitOf(part: Part, current: string | undefined, digest: Digester): Fit | undefined {
  if (!('text' in part.shipped)) return undefined;
  if (current === undefined) return 'missing';
  if (part.policy === 'union') return 'match';
  return digest(canonical(part.locator, part.shipped.text)) === digest(current) ? 'match' : 'differs';
}

type TextOf = (path: string) => string | undefined;

const folderNote = ({ path }: FolderConflict): string => `conflict edited folder:${path}; answer with --force=${path}`;

function foldersOf({ locator }: Part, folders: readonly FolderConflict[]): FolderConflict[] {
  if (locator.kind !== 'skill') return [];
  const paths = [folderPath(locator.name), agentPath(locator.name)];
  return folders.filter(({ path }) => paths.includes(path));
}

function answerOf({ part, decision }: Entry): string[] {
  const path = pathOf(part.locator);
  if (decision.do !== 'conflict') return [];
  if (decision.why === 'reshaped') return [`answer with --keep=${path}, since no --force takes another shape`];
  return [`answer with --keep=${path} or --force=${path}`];
}

function restOf({ entry, fit }: Fitted, textOf: TextOf): string[] {
  const { locator, policy } = entry.part;
  const path = pathOf(locator);
  if (fit === 'differs') return ['a seed, left as yours and not recorded'];
  if (fit !== 'missing') return [];
  const within = locator.kind === 'block' && textOf(path) !== undefined ? [`a block in ${path}`] : [];
  const unless = policy === 'tool' ? [`unless --keep=${path} holds its file`] : [];
  return [['created', ...within, ...unless].join(', ')];
}

function notesOf(one: Fitted, { textOf, folders }: Seen): string[] {
  const asked = [...foldersOf(one.entry.part, folders).map(folderNote), ...answerOf(one.entry)];
  return asked.length > 0 ? asked : restOf(one, textOf);
}

function linesOf(one: Fitted, entries: readonly Entry[], seen: Seen): string[] {
  const head = [`${one.fit} ${one.entry.part.key}`, ...notesOf(one, seen)].join('; ');
  return one.fit === 'differs' ? [head, ...diffOf(one.entry, entries, seen.textOf)] : [head];
}

interface Seen {
  readonly textOf: TextOf;
  readonly folders: readonly FolderConflict[];
}

const unheld = (folders: readonly FolderConflict[], fitted: readonly Fitted[]): FolderConflict[] => {
  const held = new Set(fitted.flatMap(({ entry }) => foldersOf(entry.part, folders)));
  return folders.filter((folder) => !held.has(folder));
};

interface Observed {
  readonly entries: readonly Entry[];
  readonly folders: readonly FolderConflict[];
  readonly textOf: TextOf;
}

export function adoptReport({ entries, folders, textOf }: Observed, digest: Digester): AdoptReport {
  const fitted = entries.flatMap((entry): Fitted[] => {
    const fit = fitOf(entry.part, entry.current, digest);
    return fit === undefined ? [] : [{ entry, fit }];
  });
  const count = (wanted: Fit): number => fitted.filter(({ fit }) => fit === wanted).length;
  const loose = unheld(folders, fitted).map(folderNote);
  return {
    lines: [...fitted.flatMap((one) => linesOf(one, entries, { textOf, folders })), ...loose],
    match: count('match'),
    differs: count('differs'),
    missing: count('missing'),
    answer: fitted.filter(({ entry }) => entry.decision.do === 'conflict').length + folders.length,
  };
}
