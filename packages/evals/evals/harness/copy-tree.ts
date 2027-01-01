import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { under } from './absolute.pure.ts';

export function copyTree(fs: Fs, source: AbsolutePath, destination: AbsolutePath): void {
  fs.makeDirectory(destination, false);
  for (const entry of fs.list(source) ?? []) {
    const from = under(source, entry.name);
    const to = under(destination, entry.name);
    if (entry.kind === 'directory') copyTree(fs, from, to);
    else copyFile(fs, from, to);
  }
}

function copyFile(fs: Fs, from: AbsolutePath, to: AbsolutePath): void {
  const read = fs.read(from);
  if (read.kind !== 'text') throw new Error(`cannot copy ${from}: ${read.kind === 'failed' ? read.code : read.kind}`);
  fs.write(to, read.text);
}
