import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, normalize, relative, resolve } from 'node:path';

import type { HostEntry, HostEntryKind, HostRead } from './node-host.types.ts';

let hostBase = '.';

export function useHostBase(location: string): void {
  hostBase = location;
}

function located(location: string): string {
  return resolve(hostBase, location);
}

export function readHostFile(location: string): HostRead {
  try {
    return { kind: 'text', text: readFileSync(located(location), 'utf8') };
  } catch (error) {
    return { kind: 'failed', errorCode: (error as { code?: string }).code };
  }
}

export function readHostUtf8(location: string): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(located(location)));
  } catch {
    return undefined;
  }
}

export function readHostDirectory(location: string): readonly HostEntry[] | undefined {
  try {
    return readdirSync(located(location), { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      kind: entryKindOf(entry.isDirectory(), entry.isFile(), entry.isSymbolicLink()),
    }));
  } catch {
    return undefined;
  }
}

function entryKindOf(directory: boolean, file: boolean, symlink: boolean): HostEntryKind {
  if (directory) return 'directory';
  if (file) return 'file';
  return symlink ? 'symlink' : 'other';
}

export function resolvedKindOf(location: string): HostEntryKind | undefined {
  try {
    const target = statSync(located(location), { throwIfNoEntry: false });
    if (target === undefined) return undefined;
    return entryKindOf(target.isDirectory(), target.isFile(), false);
  } catch {
    return undefined;
  }
}

export function realHostPath(location: string): string | undefined {
  try {
    return realpathSync(located(location));
  } catch {
    return undefined;
  }
}

export function hostPathOf(root: string, segments: readonly string[]): string {
  return join(root, ...segments);
}

export function normaliseHostPath(location: string): string {
  return normalize(location);
}

export function absoluteHostPath(location: string): string {
  return located(location);
}

export function relativeHostPath(root: string, location: string): string {
  return relative(located(root), located(location));
}

export function namedHostPath(location: string): string | undefined {
  const parent = realHostPath(dirname(location));
  return parent === undefined ? undefined : join(parent, basename(location));
}

export function parentHostPath(location: string): string {
  return dirname(location);
}
