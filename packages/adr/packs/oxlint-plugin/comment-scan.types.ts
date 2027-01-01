export interface Comment {
  readonly block: boolean;
  readonly start: number;
  readonly end: number;
  readonly body: string;
}

export interface Frame {
  mode: 'code' | 'template' | 'tag' | 'children';
  depth: number;
  nested: boolean;
  closing: boolean;
}

export interface Scan {
  readonly src: string;
  i: number;
  readonly jsx: boolean;
  valueBefore: boolean;
  comments: Comment[];
  stack: Frame[];
}
