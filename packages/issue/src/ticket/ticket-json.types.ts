interface Login {
  readonly login: string;
}

export interface TrackerState {
  readonly number: number;
  readonly labels: readonly { readonly name: string }[];
  readonly state: string;
  readonly stateReason?: string | null;
  readonly closedAt?: string | null;
}

export interface TrackerTicket extends TrackerState {
  readonly title: string;
  readonly body: string;
  readonly author?: Login | null;
  readonly updatedAt: string;
  readonly url?: string;
  readonly comments: readonly {
    readonly author?: Login | null;
    readonly createdAt: string;
    readonly body: string;
    readonly url?: string;
    readonly viewerDidAuthor?: boolean;
  }[];
}
