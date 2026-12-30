import type { Hash } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { ticketText } from '../triage/message.pure.ts';
import type { Triable } from './run.types.ts';
import type { Column, ScoreResult } from './score.types.ts';

export const DEFAULT_MODEL = 'default';

export const rulesOf = ({ fields }: TriageConfig): Readonly<Record<string, readonly string[]>> =>
  Object.fromEntries(
    Object.entries(fields)
      .map(([name, { rules = [] }]) => [name, rules] as const)
      .filter(([, rules]) => rules.length > 0),
  );

export const columnsOf = ({ list = [], fields }: TriageConfig): readonly Column[] =>
  list.map((field) => ({ field, values: Object.keys(fields[field]?.values ?? {}) }));

export const readingText = ({ ticketFile, waiting, states }: TriageConfig): string => {
  const { id, title, body, labels, comments } = ticketFile ?? {};
  return JSON.stringify([id, title, body, labels, comments, waiting, states[waiting]?.label]);
};

type TicketHashes = NonNullable<ScoreResult['ticketHashes']>;

export const ticketHashesOf = (hash: Hash, cases: readonly Triable[]): TicketHashes =>
  Object.fromEntries(cases.map(({ id, ticket }) => [id, hash.sha256(ticketText(ticket))]));

export function ticketsReadAnew({ ticketHashes }: ScoreResult, today: TicketHashes): readonly string[] {
  if (ticketHashes === undefined) return [];
  return Object.entries(ticketHashes)
    .filter(([id, hash]) => !Object.hasOwn(today, id) || today[id] !== hash)
    .map(([id]) => id);
}
