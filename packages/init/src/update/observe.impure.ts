import { join, relative } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { extract } from './extract.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Observation } from './observe.types.ts';
import type { Part } from './part.types.ts';

const NOT_A_LINK = '(not a link)';

const BROKEN_LINK = '(a link whose target is missing)';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function linkText(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const link = at(cwd, path);
  const kind = fs.kindOf(link, false);
  if (kind === undefined) return undefined;
  if (kind !== 'symlink') return NOT_A_LINK;
  const target = fs.realPath(link);
  const folder = fs.realPath(at(cwd, join(path, '..')));
  if (target === undefined || folder === undefined) return BROKEN_LINK;
  return relative(folder, target).split('\\').join('/');
}

function fileText(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const read = fs.read(at(cwd, path));
  if (read.kind === 'failed') throw new Error(`cannot read ${path}: ${read.code}`);
  return read.kind === 'text' ? read.text : undefined;
}

function partText(
  part: Part,
  texts: (path: string) => string | undefined,
  links: (path: string) => string | undefined,
) {
  const { locator } = part;
  if (locator.kind === 'link') return links(locator.path);
  try {
    return extract(locator, texts(pathOf(locator)));
  } catch (error) {
    return `(cannot be read: ${error instanceof Error ? error.message : String(error)})`;
  }
}

export function observeParts(parts: readonly Part[], fs: Fs, cwd: AbsolutePath): Observation {
  const cache = new Map<string, string | undefined>();
  const textOf = (path: string): string | undefined => {
    if (!cache.has(path)) cache.set(path, fileText(fs, cwd, path));
    return cache.get(path);
  };
  const links = (path: string): string | undefined => linkText(fs, cwd, path);
  return { currents: new Map(parts.map((part) => [part.key, partText(part, textOf, links)])), textOf };
}
