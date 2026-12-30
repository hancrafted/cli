import type { NotedMove } from '../evidence/move.types.ts';
import type { Ready, Write } from './write-triage.types.ts';

export function noteWrites(write: Write, { plan, ticket }: Ready, move?: NotedMove): void {
  const { id, store } = write;
  const time = new Date(write.now()).toISOString();
  store.intend({ id, time, ticket: ticket.id, labels: plan.add, ...(move === undefined ? {} : { move }) });
}
