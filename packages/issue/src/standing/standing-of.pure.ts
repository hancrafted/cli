import type { BarConfig, PartConfig, TriageConfig } from '../config/config.types.ts';
import { doubtfulMove } from '../evidence/held-parts.pure.ts';
import type { Unreadable } from '../record/decision.types.ts';
import { isUnknownModel } from '../score/unknown-model.pure.ts';
import { overruledSince } from './fall.pure.ts';
import { isScoredNext, newestFall, standingEarned, watchedFrom } from './in-ledger.pure.ts';
import { barOf, partOf, seenOf, sinceOf } from './part-of.pure.ts';
import { MOST_TICKETS } from './row.pure.ts';
import { missedScore, missingScore, SCORE_NAMES, scoreLine, scoreProblem } from './scores.pure.ts';
import type { PartFacts, Standing, Standings } from './standing.types.ts';

type Reason = string | undefined;

function lacking({ version }: PartFacts, { bar }: PartConfig): readonly Reason[] {
  return [
    isUnknownModel(version.model) ? 'the model is not known; a run with --model names it by its full name' : undefined,
    bar === undefined ? 'the config names no bar for it' : undefined,
  ];
}

const brokenFile = ([first]: readonly Unreadable[]): Reason =>
  first === undefined ? undefined : `${first.file} ${first.problem}; repair or remove it`;

const neededProof = ({ score, confirmed }: BarConfig): string =>
  [
    ...(score === undefined ? [] : [`a ${SCORE_NAMES[score]} that starts after that and meets its bar`]),
    ...(confirmed === undefined ? [] : [`${confirmed} tickets confirmed in a row after that`]),
  ].join(' and ');

function fallenReason(facts: PartFacts, part: string, bar: BarConfig): Reason {
  const fall = newestFall(facts, part);
  if (fall === undefined) return undefined;
  return `it fell back on ${fall.at}: ${fall.why}. It needs ${neededProof(bar)}, and then a new since`;
}

function unearnedReason(facts: PartFacts, { score, confirmed }: BarConfig): Reason {
  const gap = missingScore(facts, score) ?? missedScore(facts, score);
  if (gap !== undefined) return gap;
  if (confirmed === undefined) return 'that its bar is met is not written down on this machine';
  const row = `no row of ${confirmed} confirmed tickets of this version is written down on this machine`;
  return `${row}; the summary counts it and writes it down once it is full`;
}

function ledgerReason(facts: PartFacts, part: string): Reason {
  const { unwritten } = seenOf(facts, part);
  if (unwritten !== undefined) return unwritten;
  const [bar, since, earned] = [barOf(facts, part), sinceOf(facts, part), standingEarned(facts, part)];
  if (earned === undefined) return fallenReason(facts, part, bar) ?? unearnedReason(facts, bar);
  if (Date.parse(earned.at) < Date.parse(since)) return undefined;
  return `its bar was seen as met only on ${earned.at}, which is not before ${since}, so set a new since`;
}

const scoreFileReason = (facts: PartFacts, part: string): Reason => scoreProblem(facts, barOf(facts, part).score);

const counted = (count: number, one: string, more: string): string => `${count} ${count === 1 ? one : more}`;

function leftOverReason({ leftOver = 0, stoppedBy = 0 }: PartFacts): Reason {
  if (leftOver === 0) return undefined;
  const left = `${counted(leftOver, 'changed ticket is', 'changed tickets are')} still to be read`;
  if (stoppedBy === 0) return `${left}: one run asks GitHub only so often, and the next run reads on`;
  const others = counted(stoppedBy, 'ticket is', 'tickets are');
  const cost = `so ${stoppedBy === 1 ? 'it' : 'each'} costs a call in every run`;
  const why = `${others} not among the newest 3,000, where the list of GitHub ends, ${cost}`;
  return `${left}, and this run had no call left for one: ${why}. The part stays held as long as that is so`;
}

function unreadReason(facts: PartFacts, part: string): Reason {
  const { unread, settled } = seenOf(facts, part);
  const isUnread = unread !== undefined || settled.some((each) => each.isUnread);
  const left = isUnread ? leftOverReason(facts) : undefined;
  return left ?? doubtfulMove(settled, sinceOf(facts, part)) ?? unread;
}

function lowerBefore(facts: PartFacts, part: string, seen: readonly string[]): Reason {
  const lower = (partOf(facts, part).after ?? [])
    .filter((name) => !seen.includes(name))
    .find((name) => stepOf(facts, name, [...seen, part]).now === 1);
  return lower === undefined ? undefined : `it comes after ${lower}, which counts as step 1`;
}

function stepOf(facts: PartFacts, part: string, seen: readonly string[] = []): Pick<Standing, 'now' | 'why'> {
  const reason = [
    ...lacking(facts, partOf(facts, part)),
    brokenFile(facts.unreadable),
    brokenFile(facts.brokenEntries),
    scoreFileReason(facts, part),
    ledgerReason(facts, part),
    unreadReason(facts, part),
    lowerBefore(facts, part, seen),
  ].find((each) => each !== undefined);
  return reason === undefined ? { now: 2, why: [] } : { now: 1, why: [reason] };
}

function brokenRow(facts: PartFacts, part: string): Reason {
  const earned = standingEarned(facts, part);
  const { row } = seenOf(facts, part);
  const { confirmed = 0 } = barOf(facts, part);
  if (earned === undefined || row === undefined) return undefined;
  if (row.unread !== undefined || row.isCutOff === true || row.tickets.length >= confirmed) return undefined;
  return `the row that met its bar on ${earned.at} was broken since, so do not switch it on now`;
}

const notesOf = (facts: PartFacts, part: string): readonly string[] =>
  [
    ...lacking(facts, partOf(facts, part)),
    scoreFileReason(facts, part),
    brokenRow(facts, part),
    seenOf(facts, part).unwritten,
  ].filter((each) => each !== undefined);

function rowOfPart(facts: PartFacts, part: string): Pick<Standing, 'confirmed' | 'confirmedNote'> {
  if (barOf(facts, part).confirmed === undefined) return { confirmed: null };
  const { row } = seenOf(facts, part);
  if (row === undefined) return { confirmed: 'unknown' };
  if (row.unread !== undefined) return { confirmed: 'unknown', confirmedNote: row.unread };
  const note = row.isCutOff ? { confirmedNote: `not known beyond the newest ${MOST_TICKETS}` } : {};
  return { confirmed: row.tickets.length, ...note };
}

function inLedger(facts: PartFacts, part: string): Pick<Standing, 'earned' | 'fallen'> {
  const fall = newestFall(facts, part);
  const fallen = fall === undefined ? null : { at: fall.at, why: fall.why };
  return { earned: standingEarned(facts, part)?.at ?? null, fallen };
}

export function standingOf(part: string, facts: PartFacts): Standing {
  const { step: configured, bar = null, since } = partOf(facts, part);
  const { unread, unwritten } = seenOf(facts, part);
  const step = configured === 1 ? { now: 1 as const, why: notesOf(facts, part) } : stepOf(facts, part);
  const overruled = unread === undefined ? overruledSince(facts, part) : [];
  return {
    ...{ part, configured, ...step },
    ...(unwritten === undefined ? {} : { unwritten }),
    ...(since === undefined ? {} : { since }),
    ...{ bar, ...inLedger(facts, part), score: scoreLine(facts, barOf(facts, part).score) },
    ...rowOfPart(facts, part),
    ...(overruled.length === 0 ? {} : { countedFrom: watchedFrom(facts, part) }),
    overruled,
  };
}

export const standingsOf = (facts: PartFacts): Standings =>
  Object.fromEntries(Object.keys(facts.config.parts).map((part) => [part, standingOf(part, facts)]));

function unsureReason(facts: PartFacts, part: string): Reason {
  const { unread, unwritten, settled } = seenOf(facts, part);
  const move = settled.find(({ isUnread }) => isUnread);
  return (
    brokenFile(facts.unreadable) ??
    brokenFile(facts.brokenEntries) ??
    unwritten ??
    unread ??
    (move === undefined ? undefined : `ticket ${move.move.ticket} ${move.problem}`)
  );
}

export const unsureParts = (facts: PartFacts): readonly string[] =>
  Object.keys(facts.config.parts)
    .filter((part) => isScoredNext(facts, part))
    .flatMap((part) => {
      const reason = unsureReason(facts, part);
      return reason === undefined ? [] : [`${part} fell back: ${reason}`];
    });

export const withStepsNow = (config: TriageConfig, standings: Standings): TriageConfig => ({
  ...config,
  parts: Object.fromEntries(
    Object.entries(config.parts).map(([name, part]) => [name, { ...part, step: standings[name]?.now ?? 1 }]),
  ),
});

export const fallenBack = (standings: Standings): readonly string[] =>
  Object.values(standings)
    .filter(({ configured, now }) => configured === 2 && now === 1)
    .map(({ part, why }) => `${part} behaves as on step 1, because ${why.join('; and ')}`);
