export type EditedKey = readonly [string, ...string[]];

export type EditedValue = string | readonly string[];

export type EditConfig = (text: string, key: EditedKey, value: EditedValue) => string;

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

export interface ListChange {
  readonly start: number;
  readonly removedCount: number;
  readonly added: readonly string[];
}

export interface BlockItem {
  readonly dash: number;
  readonly indent: number;
  readonly start: number;
  readonly end: number;
}
