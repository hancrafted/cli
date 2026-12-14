export type RelPath = string & { readonly __brand: 'RelPath' };
export type PartKey = string & { readonly __brand: 'PartKey' };
export type Digest = string & { readonly __brand: 'Digest' };

export type Locator =
  | { kind: 'file'; path: RelPath }
  | { kind: 'block'; path: RelPath; name: string; comment: 'html' | 'hash' }
  | { kind: 'json'; path: RelPath; pointer: string }
  | { kind: 'jsonItem'; path: RelPath; pointer: string; item: string }
  | { kind: 'line'; path: RelPath; line: string }
  | { kind: 'link'; path: RelPath }
  | { kind: 'skill'; name: string };

export type Policy = 'tool' | 'seed' | 'union';

export type Shipped = { readonly text: string } | { readonly retired: true };

export interface Part {
  readonly key: PartKey;
  readonly locator: Locator;
  readonly policy: Policy;
  readonly shipped: Shipped;
}
