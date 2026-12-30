import { reasonOf } from '../command/reason-of.pure.ts';
import { movesThatCount } from '../evidence/held-parts.pure.ts';
import type { OwnMove, Settled } from '../evidence/move.types.ts';
import { settledMoves } from '../evidence/settled-moves.impure.ts';
import { isUnknownModel } from '../score/unknown-model.pure.ts';
import { dueEntry, proofOf } from './due-entry.pure.ts';
import {
  isEarnedAnew,
  isEarnedOnlyBefore,
  isScoredNext,
  isSwitchedOn,
  lastFall,
  watchedFrom,
} from './in-ledger.pure.ts';
import type { LedgerEntry } from './ledger.types.ts';
import { barOf, NOTHING_SEEN, partOf, seenOf } from './part-of.pure.ts';
import { readRow, readSince } from './read-tickets.impure.ts';
import type { TicketsAsked } from './read-tickets.types.ts';
import { standingsOf, unsureParts } from './standing-of.pure.ts';
import type { PartFacts, JudgedParts, PartSeen, PartsAsked } from './standing.types.ts';

const NOT_READ = 'the tracker was not read';

function factsBefore(given: PartsAsked): PartFacts {
  const { config, version, bars, measured, setHashes, problems, records, beforeScore } = given;
  const { entries, unreadable: brokenEntries } = given.ledger.read();
  const read = { unreadable: records.unreadable, entries, brokenEntries };
  return { config, version, bars, measured, setHashes, problems, beforeScore, ...read, seen: {} };
}

function isWatched({ withProgress = false }: PartsAsked, facts: PartFacts, part: string): boolean {
  if (isScoredNext(facts, part)) return true;
  if (isEarnedOnlyBefore(facts, part)) return withProgress || proofOf(facts, part) !== undefined;
  return isSwitchedOn(facts, part) || (withProgress && partOf(facts, part).step === 2);
}

const unreadPart = (isSeen: boolean, needed: number | undefined): PartSeen => ({
  ...NOTHING_SEEN,
  ...(isSeen ? { unread: NOT_READ } : {}),
  ...(needed === undefined ? {} : { row: { tickets: [], unread: NOT_READ } }),
});

async function readLive(asked: TicketsAsked, part: string, from: string): Promise<PartSeen> {
  const live = await readSince(asked, part, from);
  return { ...live, settled: await settledMoves(asked, movesThatCount(asked, part, from)) };
}

async function readPart(given: PartsAsked, facts: PartFacts, part: string): Promise<PartSeen> {
  const { reader, config, records, version } = given;
  const needed = given.withProgress === true ? barOf(facts, part).confirmed : undefined;
  const isSeen = isWatched(given, facts, part);
  if (reader === undefined) return unreadPart(isSeen, needed);
  const asked = { config, records, reader, version, isActTimed: isEarnedAnew(facts, part) };
  const live = isSeen ? await readLive(asked, part, watchedFrom(facts, part)) : NOTHING_SEEN;
  if (needed === undefined) return live;
  return { ...live, row: await readRow(asked, { part, needed, fell: lastFall(facts, part) }) };
}

async function readParts(given: PartsAsked, facts: PartFacts): Promise<PartFacts['seen']> {
  if (isUnknownModel(facts.version.model)) return {};
  const parts = Object.keys(facts.config.parts);
  const read = await Promise.all(parts.map(async (part) => [part, await readPart(given, facts, part)] as const));
  return Object.fromEntries(read);
}

const whatEntrySays = (entry: LedgerEntry): string =>
  entry.kind === 'earned' ? 'its bar is met' : `it no longer holds (${entry.why})`;

function writtenDown({ ledger, now }: PartsAsked, facts: PartFacts): PartFacts & Pick<JudgedParts, 'written'> {
  const written: LedgerEntry[] = [];
  const seen = { ...facts.seen };
  for (const part of Object.keys(facts.config.parts)) {
    const entry = dueEntry(facts, part, now());
    if (entry === undefined) continue;
    try {
      ledger.write(entry);
      written.push(entry);
    } catch (error) {
      const unwritten = `${whatEntrySays(entry)}, which cannot be written down: ${reasonOf(error)}`;
      seen[part] = { ...seenOf(facts, part), unwritten };
    }
  }
  return { ...facts, entries: [...facts.entries, ...written], seen, written };
}

async function settledToo({ config, records, reader, alsoSettle = [] }: PartsAsked): Promise<readonly Settled[]> {
  const moves: readonly OwnMove[] = alsoSettle;
  return reader === undefined ? [] : settledMoves({ config, reader, records }, moves);
}

export async function judgeParts(given: PartsAsked): Promise<JudgedParts> {
  const before = factsBefore(given);
  const seen = await readParts(given, before);
  const [leftOver, stoppedBy] = [given.reader?.leftOver().length, given.reader?.stoppedBy()];
  const { written, ...facts } = writtenDown(given, { ...before, seen, leftOver, stoppedBy });
  const settled = [...Object.values(seen).flatMap((each) => each.settled), ...(await settledToo(given))];
  const { brokenEntries } = before;
  return { standings: standingsOf(facts), settled, written, unsure: unsureParts(facts), brokenEntries };
}
