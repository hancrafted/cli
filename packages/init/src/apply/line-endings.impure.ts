import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

function convert(fs: Fs, path: AbsolutePath): void {
  const read = fs.read(path);
  if (read.kind !== 'text' || read.text.includes('\0') || !read.text.includes('\r\n')) return;
  fs.write(path, read.text.replaceAll('\r\n', '\n'));
}

export function normalizeLineEndings(fs: Fs, directory: AbsolutePath): void {
  for (const entry of fs.list(directory) ?? []) {
    const path = join(directory, entry.name) as AbsolutePath;
    if (entry.kind === 'directory') normalizeLineEndings(fs, path);
    else if (entry.kind === 'file') convert(fs, path);
  }
}
