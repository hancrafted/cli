export interface OutlineHeading {
  level: number;
  content: string;
}

export interface OutlineSection {
  heading: OutlineHeading;
  blocks: readonly BlockKind[];
}

export type BlockKind = 'prose' | 'ordered-list' | 'unordered-list';
