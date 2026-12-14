import type { Digest } from './part.types.ts';

export type Digester = (text: string) => Digest;
