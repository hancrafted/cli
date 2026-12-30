import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { Unreadable } from './decision.types.ts';

export type StorePorts = Pick<Ports, 'fs' | 'machine'>;

export interface NewRecord {
  readonly folder: AbsolutePath;
  readonly name: string;
  readonly item: object;
}

export interface RecordFolder<Item> {
  readonly path: AbsolutePath;
  readonly parse: (text: string) => Item | string;
}

export interface RecordsRead<Item> {
  readonly items: readonly Item[];
  readonly unreadable: readonly Unreadable[];
}
