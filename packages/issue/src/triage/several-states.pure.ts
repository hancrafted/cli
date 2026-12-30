import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { hasLabel } from './field-labels.pure.ts';

export function severalStates({ id, labels }: Ticket, { states }: TriageConfig): string | undefined {
  const carried = Object.values(states).flatMap(({ label }) =>
    label !== undefined && hasLabel(labels, label) ? [JSON.stringify(label)] : [],
  );
  if (carried.length < 2) return undefined;
  return `ticket ${id} has the labels of ${carried.length} states, ${carried.join(' and ')}: remove all but one`;
}
