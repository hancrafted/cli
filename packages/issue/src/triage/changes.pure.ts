import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { sameLabels } from './field-labels.pure.ts';
import { notWaiting } from './judge-run.pure.ts';

const commentsOf = ({ comments }: Ticket): string =>
  JSON.stringify(comments.map(({ author, writtenAt, text }) => [author, writtenAt, text]));

export function changesSince(before: Ticket, after: Ticket, config: TriageConfig): readonly string[] {
  const found: readonly (readonly [boolean, string])[] = [
    [!after.open, 'it was closed'],
    [after.open && notWaiting(after, config) !== undefined, 'it is not waiting any more'],
    [before.title !== after.title, 'its title changed'],
    [before.body !== after.body, 'its body changed'],
    [!sameLabels(before.labels, after.labels), 'its labels changed'],
    [commentsOf(before) !== commentsOf(after), 'its comments changed'],
  ];
  return found.filter(([holds]) => holds).map(([, change]) => change);
}
