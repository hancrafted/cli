import type { BlockComment, Digest, PartKey } from './part.types.ts';

export type Recorded =
  | {
      readonly policy: 'tool' | 'seed' | 'union';
      readonly digest: Digest;
      readonly comment?: BlockComment;
    }
  | { readonly policy: 'kept' };

export interface Manifest {
  readonly schema: 1;
  readonly writer: string;
  readonly parts: Readonly<Record<PartKey, Recorded>>;
  readonly labels?: LabelsRecord;
}

export type LabelsRecord = Digest | { readonly pending: Digest };
