import { dirname, join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { Action } from '../plan/plan.types.ts';
import { planConflicts } from './conflicts.pure.ts';
import type { Existing } from './conflicts.types.ts';

function linkState(fs: Fs, absolute: AbsolutePath, linkTarget: string | undefined): Existing {
  const wanted =
    linkTarget === undefined ? undefined : fs.realPath(join(dirname(absolute), linkTarget) as AbsolutePath);
  return { kind: 'link', ours: wanted !== undefined && fs.realPath(absolute) === wanted };
}

function existingAt(fs: Fs, absolute: AbsolutePath, linkTarget: string | undefined): Existing {
  const kind = fs.kindOf(absolute, false);
  if (kind === undefined) return { kind: 'missing' };
  if (kind === 'symlink') return linkState(fs, absolute, linkTarget);
  const read = kind === 'file' ? fs.read(absolute) : undefined;
  return read?.kind === 'text' ? { kind: 'text', text: read.text } : { kind: 'other' };
}

const skipped = (name: string): boolean => name.startsWith('.') || name === 'node_modules';

function holdsJavaScript(fs: Fs, folder: AbsolutePath): boolean {
  return (fs.list(folder) ?? []).some((entry) => {
    if (skipped(entry.name)) return false;
    if (entry.kind === 'directory') return holdsJavaScript(fs, join(folder, entry.name) as AbsolutePath);
    return entry.kind === 'file' && entry.name.endsWith('.js');
  });
}

export function conflictsInProject(actions: readonly Action[], fs: Fs, cwd: AbsolutePath): string[] {
  const signs = { javaScriptFiles: holdsJavaScript(fs, cwd) };
  return planConflicts(
    actions,
    (path, linkTarget) => existingAt(fs, join(cwd, path) as AbsolutePath, linkTarget),
    signs,
  );
}
