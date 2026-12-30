import { movesThatCount } from '../evidence/held-parts.pure.ts';
import { settledMoves } from '../evidence/settled-moves.impure.ts';
import { reasonOf } from '../command/reason-of.pure.ts';
import type { Settled } from '../evidence/move.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import { readVerdicts } from './read-verdicts.impure.ts';
import { isKnownModel, standingsOf } from './standing-of.pure.ts';
import type { Judged, PartsAsked } from './standing.types.ts';

const NOT_READ = 'the tracker was not read';

const unreadIn = (settled: readonly Settled[]): string | undefined => {
  const found = settled.find(({ problem = '' }) => problem.startsWith('cannot be read'));
  return found === undefined ? undefined : `ticket ${found.move.ticket} ${found.problem}`;
};

function partsToRead({ config, everyPart }: PartsAsked): readonly string[] {
  return Object.keys(config.parts).filter(
    (name) => everyPart === true || (config.parts[name]?.step === 2 && config.parts[name]?.bar !== undefined),
  );
}

async function read(given: PartsAsked, reader: TicketReader) {
  const { config, records, version, alsoSettle = [] } = given;
  const counting = Object.keys(config.parts).flatMap((part) => movesThatCount(config, records, part));
  const moves = [...new Map([...counting, ...alsoSettle].map((move) => [move.id, move])).values()];
  const settled = await settledMoves({ config, reader, records }, moves);
  if (!isKnownModel(version.model)) return { settled, verdicts: [], unread: unreadIn(settled) };
  const found = await readVerdicts({ config, records, reader, version, parts: partsToRead(given) });
  return { settled, verdicts: found.verdicts, unread: unreadIn(settled) ?? found.unread };
}

async function readOrNot(given: PartsAsked) {
  const { reader } = given;
  if (reader === undefined) return { settled: [], verdicts: [], unread: NOT_READ };
  try {
    return await read(given, reader);
  } catch (error) {
    return { settled: [], verdicts: [], unread: reasonOf(error) };
  }
}

export async function judgeParts(given: PartsAsked): Promise<Judged> {
  const { config, records, version, measured, setHashes, problems } = given;
  const facts = { config, records, version, measured, setHashes, problems, ...(await readOrNot(given)) };
  return { standings: standingsOf(facts), settled: facts.settled };
}
