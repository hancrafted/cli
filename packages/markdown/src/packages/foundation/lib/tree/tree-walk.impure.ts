import { hostPathOf, readHostDirectory, realHostPath, resolvedKindOf } from '../platform/node-host.impure.ts';
import type { HostEntryKind } from '../platform/node-host.types.ts';
import { isInsideRoot } from './containment.pure.ts';
import { actionFor } from './corpus-entry.pure.ts';
import type { EntryKind } from './tree-entry.types.ts';
import { childPath } from './tree-path.pure.ts';

type EntryReading = EntryKind | 'escaped';

function readingOf(rootReal: string, absolute: string, kind: HostEntryKind): EntryReading {
  if (kind !== 'symlink') return kind;

  const real = realHostPath(absolute);
  if (real === undefined) return 'other';
  if (!isInsideRoot(rootReal, real)) return 'escaped';

  const target = resolvedKindOf(absolute);
  if (target === 'directory') return 'linked-directory';
  return target === 'file' ? 'file' : 'other';
}

interface Walk {
  rootReal: string;
  into: string[];
}

function collectInto(walk: Walk, absolute: string, relative: string): boolean {
  const entries = readHostDirectory(absolute);
  if (entries === undefined) return false;

  for (const entry of entries) {
    const childAbsolute = hostPathOf(absolute, [entry.name]);
    const reading = readingOf(walk.rootReal, childAbsolute, entry.kind);
    if (reading === 'escaped') return false;

    const action = actionFor(reading, entry.name);

    if (action === 'collect') {
      walk.into.push(childPath(relative, entry.name));
      continue;
    }

    if (action === 'ignore') continue;

    const read = collectInto(walk, childAbsolute, childPath(relative, entry.name));
    if (!read) return false;
  }

  return true;
}

export function walkTree(root: string): readonly string[] | undefined {
  const rootReal = realHostPath(root);
  if (rootReal === undefined) return undefined;

  const found: string[] = [];
  const read = collectInto({ rootReal, into: found }, root, '');
  return read ? found : undefined;
}
