export interface TicketComment {
  readonly author: string;
  readonly writtenAt: string;
  readonly text: string;
}

export interface OwnComments {
  readonly newest?: string;
  readonly count: number;
}

export interface TicketText {
  readonly title: string;
  readonly body: string;
  readonly comments: readonly TicketComment[];
  readonly sentLabels?: readonly string[];
}

export interface Ticket extends TicketText {
  readonly id: string;
  readonly labels: readonly string[];
  readonly open: boolean;
  readonly author: string;
  readonly updatedAt: string;
  readonly ownComments: OwnComments;
}

export interface TicketSource {
  read(id: string): Promise<Ticket>;
}
