import { skillsSent } from '../evidence/skills-text.impure.ts';
import type { Records } from '../record/decision.types.ts';
import type { Version } from '../record/verdict.types.ts';
import type { LedgerEntry } from '../standing/ledger.types.ts';
import { onThisMachine } from '../standing/on-this-machine.impure.ts';
import { judgeParts } from '../standing/standings.impure.ts';
import { printable } from './printable.pure.ts';
import { reasonOf } from './reason-of.pure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';

const NO_RECORDS: Records = { decisions: [], intents: [], unreadable: [] };

const told = (entry: LedgerEntry): string =>
  entry.kind === 'earned'
    ? `${entry.part} met its bar, written down on ${entry.at}; a since after that switches it on`
    : `${entry.part} fell back, written down on ${entry.at}: ${entry.why}`;

export async function writeStandings(
  { ports, cwd, io }: Pick<ScoreRequest, 'ports' | 'cwd' | 'io'>,
  { config, hashes }: Pick<Plan, 'config' | 'hashes'>,
  { agent, model, effort }: Pick<Version, 'agent' | 'model' | 'effort'>,
): Promise<void> {
  const say = (text: string): void => io.err(`issue score: ${printable(text)}\n`);
  try {
    const skillHash = ports.hash.sha256(skillsSent(ports.assets, config));
    const version = { agent, model, effort, skillHash, fieldsHash: hashes.config };
    const given = { config, records: NO_RECORDS, version, ...onThisMachine({ ports, config, cwd }) };
    const { written, standings } = await judgeParts(given);
    for (const entry of written) say(told(entry));
    for (const { part, unwritten } of Object.values(standings))
      if (unwritten !== undefined) say(`${part}: ${unwritten}`);
  } catch (error) {
    say(`the standing of the parts is not written down: ${reasonOf(error)}`);
  }
}
