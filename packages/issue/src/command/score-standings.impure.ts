import { skillsSent } from '../evidence/skills-text.impure.ts';
import type { Records } from '../record/decision.types.ts';
import type { Version } from '../record/verdict.types.ts';
import type { ScoreName } from '../config/config.types.ts';
import type { LedgerEntry } from '../standing/ledger.types.ts';
import type { Standings } from '../standing/standing.types.ts';
import { isUnknownModel } from '../score/unknown-model.pure.ts';
import { onThisMachine } from '../standing/on-this-machine.impure.ts';
import { judgeParts } from '../standing/standings.impure.ts';
import { printable } from './printable.pure.ts';
import { reasonOf } from './reason-of.pure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';
import { trackedOn } from './tracked.impure.ts';

const LATER_THAN_THE_FALL_MILLISECONDS = 10;

const NO_RECORDS: Records = { decisions: [], intents: [], unreadable: [] };

const told = (entry: LedgerEntry): string =>
  entry.kind === 'earned'
    ? `${entry.part} met its bar, written down on ${entry.at}; a since after that switches it on`
    : `${entry.part} fell back, written down on ${entry.at}: ${entry.why}`;

type Request = Pick<ScoreRequest, 'ports' | 'cwd' | 'io'>;

type Basis = Pick<Plan, 'config' | 'hashes'>;

type Run = Pick<Version, 'agent' | 'model' | 'effort'>;

const say = ({ io }: Request, text: string): void => io.err(`issue score: ${printable(text)}\n`);

function judgedFor({ ports, cwd }: Request, { config, hashes }: Basis, { agent, model, effort }: Run) {
  const skillHash = ports.hash.sha256(skillsSent(ports.assets, config));
  const version = { agent, model, effort, skillHash, fieldsHash: hashes.config };
  return { config, version, ...onThisMachine({ ports, config, cwd }) };
}

export async function writeStandings(request: Request, basis: Basis, run: Run): Promise<void> {
  try {
    const { written, standings } = await judgeParts({ ...judgedFor(request, basis, run), records: NO_RECORDS });
    for (const entry of written) say(request, told(entry));
    for (const { part, unwritten } of Object.values(standings))
      if (unwritten !== undefined) say(request, `${part}: ${unwritten}`);
  } catch (error) {
    say(request, `the standing of the parts is not written down: ${reasonOf(error)}`);
  }
}

interface ScoreToPay extends Run {
  readonly score: ScoreName;
  readonly startedAt?: string;
}

function refuseOldResult(standings: Standings, { score, startedAt }: ScoreToPay): void {
  if (startedAt === undefined) return;
  const parts = Object.values(standings).filter(({ bar }) => bar?.score === score);
  const fell = parts.filter(({ fallen }) => fallen !== null && Date.parse(fallen.at) >= Date.parse(startedAt));
  const [first] = fell;
  if (first === undefined || fell.length < parts.length) return;
  const when = `${first.part} fell back on ${first.fallen?.at}, after this result was started`;
  throw new Error(`cannot continue: ${when}, so it counts for no part; start a new run`);
}

export async function writeFallsBefore(request: Request, basis: Basis, paid: ScoreToPay): Promise<void> {
  const { ports, cwd } = request;
  const { tracker } = basis.config;
  if (tracker === undefined || isUnknownModel(paid.model)) return;
  const { store, readerNow } = trackedOn(ports, { repository: tracker.repository, cwd });
  const asked = { records: store.read(), reader: readerNow(), beforeScore: paid.score };
  const { written, unsure, standings } = await judgeParts({ ...judgedFor(request, basis, paid), ...asked });
  for (const entry of written) say(request, told(entry));
  if (unsure.length > 0) {
    const why = 'A fall that is seen only later makes the score count for nothing';
    throw new Error(`no agent starts, because nobody can tell whether ${unsure.join('; and whether ')}. ${why}`);
  }
  refuseOldResult(standings, paid);
  if (written.length > 0) await ports.clock.sleep(LATER_THAN_THE_FALL_MILLISECONDS);
}
