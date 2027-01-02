export interface Splice {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

export interface Source {
  readonly text: string;
  readonly lineBreak: string;
}

export interface FlowEntry {
  readonly start: number;
  readonly end: number;
  readonly comma: number | undefined;
}
