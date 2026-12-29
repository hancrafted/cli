import type { FieldConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { JevRun } from './score.types.ts';

export type Classification = Omit<JevRun, 'milliseconds'>;

export interface LabelClassifier {
  classify(ticket: Ticket, fields: Readonly<Record<string, FieldConfig>>): Promise<Classification>;
}

export interface JevAccess {
  readonly live: boolean;
  readonly apiKey: string | undefined;
  readonly fetch: typeof fetch;
}
