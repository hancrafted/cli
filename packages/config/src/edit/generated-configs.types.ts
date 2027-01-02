export type Quote = 'none' | 'single' | 'double';
export type ListStyle =
  | 'inline'
  | 'inline with a last comma'
  | 'lines'
  | 'lines with a last comma'
  | 'block'
  | 'flush block';

interface Item {
  readonly text: string;
  readonly comment: string;
}

export interface Entry {
  readonly name: string;
  readonly above: string;
  readonly comment: string;
  readonly quote: Quote;
  readonly value: string | { readonly style: ListStyle; readonly items: readonly Item[] };
}

export interface Section {
  readonly name: string;
  readonly above: string;
  readonly style: 'block' | 'flow';
  readonly entries: readonly Entry[];
}

export interface GeneratedConfig {
  readonly sections: readonly Section[];
  readonly lineBreak: string;
  readonly endsWithLineBreak: boolean;
}

export interface Place {
  readonly section: string;
  readonly entry: string;
}
