import type { Version } from '../record/verdict.types.ts';
import { isUnknownModel } from '../score/unknown-model.pure.ts';
import { versionOf } from '../record/version.pure.ts';
import { fallOf } from './fall.pure.ts';
import { isEarnedOnlyBefore, isScoredNext, isSwitchedOn, lastFall, standingEarned } from './in-ledger.pure.ts';
import type { Earned, LedgerEntry, Proof } from './ledger.types.ts';
import { barOf, seenOf } from './part-of.pure.ts';
import { newestScore, scoreProblem } from './scores.pure.ts';
import type { PartFacts } from './standing.types.ts';

type ByScore = Required<Pick<Proof, 'from' | 'score'>>;

function provenByScore(facts: PartFacts, part: string): ByScore | undefined {
  const { score } = barOf(facts, part);
  const newest = newestScore(facts, score);
  if (scoreProblem(facts, score) !== undefined || newest?.met !== true) return undefined;
  const { at, progress } = newest;
  return Date.parse(at) > lastFall(facts, part) ? { from: at, score: { at, progress } } : undefined;
}

type ByRow = Required<Pick<Proof, 'from' | 'tickets'>>;

function provenByRow(facts: PartFacts, part: string, needed: number): ByRow | undefined {
  const row = seenOf(facts, part).row;
  if (facts.unreadable.length > 0 || row?.from === undefined || row.unread !== undefined) return undefined;
  if (row.tickets.length < needed) return undefined;
  return { from: row.from, tickets: row.tickets.slice(0, needed) };
}

function provenBy(facts: PartFacts, part: string): readonly (ByScore | ByRow | undefined)[] {
  const { score, confirmed } = barOf(facts, part);
  return [
    ...(score === undefined ? [] : [provenByScore(facts, part)]),
    ...(confirmed === undefined ? [] : [provenByRow(facts, part, confirmed)]),
  ];
}

export function proofOf(facts: PartFacts, part: string): Proof | undefined {
  const needed = provenBy(facts, part);
  const proven = needed.filter((each) => each !== undefined);
  const [from] = proven.map((each) => each.from).toSorted((left, right) => Date.parse(left) - Date.parse(right));
  return proven.length < needed.length || from === undefined ? undefined : { ...Object.assign({}, ...proven), from };
}

interface Seen {
  readonly part: string;
  readonly at: string;
  readonly version: Version;
}

function fallenNow(facts: PartFacts, seen: Seen, provenFrom?: number): LedgerEntry | undefined {
  const why = facts.unreadable.length > 0 ? undefined : fallOf(facts, seen.part, provenFrom);
  return why === undefined ? undefined : { kind: 'fallen', ...seen, why };
}

function setHashOf(facts: PartFacts, part: string): Pick<Earned, 'setHash'> {
  const { score } = barOf(facts, part);
  const setHash = score === undefined ? undefined : facts.setHashes[score];
  return setHash === undefined ? {} : { setHash };
}

function fallenBefore(facts: PartFacts, seen: Seen): LedgerEntry | undefined {
  if (!isEarnedOnlyBefore(facts, seen.part)) return undefined;
  const proof = proofOf(facts, seen.part);
  return fallenNow(facts, seen, proof === undefined ? undefined : Date.parse(proof.from));
}

function earnedNow(facts: PartFacts, seen: Seen): Earned | undefined {
  const { part } = seen;
  const bar = facts.bars[part];
  const proof = facts.brokenEntries.length > 0 ? undefined : proofOf(facts, part);
  if (proof === undefined || bar === undefined) return undefined;
  return { kind: 'earned', ...seen, bar, ...setHashOf(facts, part), proof };
}

export function dueEntry(facts: PartFacts, part: string, now: string): LedgerEntry | undefined {
  if (isUnknownModel(facts.version.model)) return undefined;
  const seen = { part, at: now, version: versionOf(facts.version) };
  if (standingEarned(facts, part) !== undefined) {
    return isSwitchedOn(facts, part) || isScoredNext(facts, part) ? fallenNow(facts, seen) : undefined;
  }
  return fallenBefore(facts, seen) ?? (facts.beforeScore === undefined ? earnedNow(facts, seen) : undefined);
}
