export interface TicketComment {
  readonly author: string;
  readonly writtenAt: string;
  readonly text: string;
}

export interface OwnComments {
  readonly newest?: string;
  readonly count: number;
}

export interface Ticket {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly labels: readonly string[];
  readonly open: boolean;
  readonly author: string;
  readonly updatedAt: string;
  readonly comments: readonly TicketComment[];
  readonly ownComments: OwnComments;
}

export interface TicketSource {
  read(id: string): Promise<Ticket>;
}
