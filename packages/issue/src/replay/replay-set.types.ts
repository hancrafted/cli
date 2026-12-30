export interface ReplayCase {
  readonly id: string;
  readonly bug: boolean;
  readonly seen: boolean;
  readonly repository: string;
  readonly before: string;
  readonly after: string;
  readonly ticket: { readonly title: string; readonly body: string };
  readonly source: { readonly url: string };
}

export interface ReplayBars {
  readonly bugs: number;
  readonly unconfirmed: number;
}

export interface ReplaySet {
  readonly notes?: readonly string[];
  readonly prepare: Readonly<Record<string, readonly string[]>>;
  readonly bars: ReplayBars;
  readonly cases: readonly ReplayCase[];
}

export interface AlreadySolved {
  readonly case: string;
  readonly script: string;
  readonly reason: string;
  readonly by: string;
}

export interface ReplayDocuments {
  readonly set: unknown;
  readonly solved: unknown;
}

export interface LoadedReplaySet {
  readonly set: ReplaySet;
  readonly solved: readonly AlreadySolved[];
  readonly text: string;
}

export type ParsedReplaySet =
  | { readonly kind: 'parsed'; readonly set: ReplaySet; readonly solved: readonly AlreadySolved[] }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };
