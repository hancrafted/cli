export interface TicketRow {
  readonly repository: string;
  readonly ticket: number;
  readonly before: string;
  readonly after: string;
  readonly bug: boolean;
  readonly seen: boolean;
}

export interface TicketList {
  readonly notes: readonly string[];
  readonly prepare: Readonly<Record<string, readonly string[]>>;
  readonly bars: Readonly<Record<'bugs' | 'unconfirmed', number>>;
  readonly cases: readonly TicketRow[];
}

export interface TicketText {
  readonly title: string;
  readonly body: string;
  readonly url: string;
}

const order = (left: TicketRow, right: TicketRow): number =>
  left.repository === right.repository
    ? left.ticket - right.ticket
    : Number(left.repository > right.repository) - Number(left.repository < right.repository);

export function checkSetOf({ notes, prepare, bars, cases }: TicketList, textOf: (row: TicketRow) => TicketText) {
  return {
    notes,
    prepare,
    bars,
    cases: cases.toSorted(order).map((row, index) => {
      const { repository, before, after, bug, seen } = row;
      const { title, body, url } = textOf(row);
      const id = `case-${String(index + 1).padStart(2, '0')}`;
      return { id, bug, seen, repository, before, after, ticket: { title, body }, source: { url } };
    }),
  };
}
