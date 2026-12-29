export interface Scan {
  readonly depth: number;
  readonly inText: boolean;
  readonly escaped: boolean;
}

export interface Found {
  readonly value: object;
  readonly end: number;
}
