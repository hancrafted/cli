interface Login {
  readonly login: string;
}

export interface TrackerTicket {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly labels: readonly { readonly name: string }[];
  readonly state: string;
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
