import type { FieldConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { JevRun } from './score.types.ts';

export type Classification = Omit<JevRun, 'milliseconds'>;

export interface LabelClassifier {
  readonly model: string;
  classify(ticket: Ticket, fields: Readonly<Record<string, FieldConfig>>): Promise<JevRun>;
}

export interface JevAccess {
  readonly live: boolean;
  readonly fetch: typeof fetch;
  readonly stopAfter: (milliseconds: number) => AbortSignal;
}
