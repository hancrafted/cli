import type { Tree } from './parity-init-diff.ts';

export function churnedFiles(rendered: Tree, formatted: Tree): string[] {
  return [...rendered]
    .filter(([path, entry]) => entry.kind === 'file' && formatted.get(path)?.text !== entry.text)
    .map(([path]) => path)
    .toSorted();
}
