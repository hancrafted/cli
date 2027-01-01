import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { Tree } from './parity-init-diff.ts';

export function snapshotTree(root: string, skip: readonly string[] = []): Tree {
  const entries = new Map<string, { kind: 'file' | 'symlink'; text: string; mode: number }>();
  const visit = (relative: string): void => {
    for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
      if (relative === '' && skip.includes(entry.name)) continue;
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      const full = join(root, path);
      if (entry.isDirectory()) visit(path);
      else if (entry.isSymbolicLink()) entries.set(path, { kind: 'symlink', text: readlinkSync(full), mode: 0 });
      else entries.set(path, { kind: 'file', text: readFileSync(full, 'utf8'), mode: lstatSync(full).mode & 0o777 });
    }
  };
  visit('');
  return entries;
}
