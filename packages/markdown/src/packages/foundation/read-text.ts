import { hostPathOf } from './lib/platform/node-host.impure.ts';
import type { FileRead } from './lib/read/file-read.types.ts';
import { rememberedRead } from './lib/read/read-memo.impure.ts';

export type { FileRead } from './lib/read/file-read.types.ts';

export function readTextIn(root: string, path: string): FileRead {
  return rememberedRead(hostPathOf(root, [path]));
}

export function readTextAt(location: string): FileRead {
  return rememberedRead(location);
}
