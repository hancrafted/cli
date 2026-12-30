import type { Writes } from './issue-command.types.ts';

function labelsText({ written, plan }: Pick<Writes, 'written' | 'plan'>): string | undefined {
  if (written.labels === 'unknown') return `perhaps the labels ${(plan?.add ?? []).join(', ')}`;
  return written.labels.length === 0 ? undefined : `the labels ${written.labels.join(', ')}`;
}

export function writtenText(writes: Pick<Writes, 'written' | 'plan'>): string {
  const comment = writes.written.comment === undefined ? undefined : 'the comment';
  const { move } = writes.written;
  const moved = move === undefined ? undefined : `${move.made === true ? '' : 'perhaps '}the state ${move.to}`;
  const parts = [comment, labelsText(writes), moved].filter((part) => part !== undefined);
  return parts.length === 0 ? 'Nothing was written to the ticket' : `Written to the ticket: ${parts.join(', ')}`;
}
