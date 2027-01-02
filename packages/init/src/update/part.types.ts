export type RelPath = string & { readonly __brand: 'RelPath' };
export type PartKey = string & { readonly __brand: 'PartKey' };
export type Digest = string & { readonly __brand: 'Digest' };

export type BlockComment = 'html' | 'hash';

export type InFileLocator =
  | { kind: 'block'; path: RelPath; name: string; comment: BlockComment }
  | { kind: 'json'; path: RelPath; pointer: string }
  | { kind: 'jsonItem'; path: RelPath; pointer: string; item: string }
  | { kind: 'line'; path: RelPath; line: string }
  | { kind: 'yaml'; path: RelPath; pointer: string }
  | { kind: 'skill'; name: string };

export type Locator =
  | { kind: 'file'; path: RelPath; nested?: readonly InFileLocator[] }
  | { kind: 'link'; path: RelPath }
  | InFileLocator;

export type Policy = 'tool' | 'seed' | 'union';

export type Shipped = { readonly text: string } | { readonly retired: true };

export type TextLocator = Exclude<Locator, { kind: 'yaml' }>;

export interface Part {
  readonly key: PartKey;
  readonly locator: Locator;
  readonly policy: Policy;
  readonly shipped: Shipped;
}
