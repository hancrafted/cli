import type { Hash } from '@hancrafted/kernel';
import type { TicketText } from './ticket.types.ts';

export function ticketHashOf(hash: Hash, { title, body, comments }: TicketText, labels: readonly string[]): string {
  const sent = comments.map(({ author, text }) => [author, text]);
  const set = [...new Set(labels.map((label) => label.toLowerCase()))].sort();
  return hash.sha256(JSON.stringify([title, body, sent, set]));
}
