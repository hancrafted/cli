export interface TicketComment {
  readonly author: string;
  readonly writtenAt: string;
  readonly text: string;
}

export interface OwnComments {
  readonly author?: string;
  readonly newest?: string;
  readonly ticketHash?: string;
  readonly count: number;
}

export interface TicketText {
  readonly title: string;
  readonly body: string;
  readonly comments: readonly TicketComment[];
  readonly sentLabels?: readonly string[];
}

export interface TicketState {
  readonly id: string;
  readonly labels: readonly string[];
  readonly open: boolean;
  readonly closedAs?: string;
  readonly closedAt?: number;
  readonly updatedAt: string;
}

export interface Ticket extends TicketText, TicketState {
  readonly author: string;
  readonly ownComments: OwnComments;
}

export interface TicketSource {
  read(id: string): Promise<Ticket>;
}
