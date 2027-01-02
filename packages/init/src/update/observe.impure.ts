import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { extract } from './extract.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Observation } from './observe.types.ts';
import type { TextLocator, Part } from './part.types.ts';

const NOT_A_LINK = '(not a link)';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function linkText(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const link = at(cwd, path);
  const kind = fs.kindOf(link, false);
  if (kind === undefined) return undefined;
  if (kind === 'file') return fileText(fs, cwd, path);
  const target = kind === 'symlink' ? fs.readLink(link) : undefined;
  return target === undefined ? NOT_A_LINK : target.split('\\').join('/');
}

function fileText(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const read = fs.read(at(cwd, path));
  if (read.kind === 'failed') throw new Error(`cannot read ${path}: ${read.code}`);
  return read.kind === 'text' ? read.text : undefined;
}

type TextOf = (path: string) => string | undefined;

function partText(locator: TextLocator, texts: TextOf, links: TextOf): string | undefined {
  if (locator.kind === 'link') return links(locator.path);
  try {
    return extract(locator, texts(pathOf(locator)));
  } catch (error) {
    return `(cannot be read: ${error instanceof Error ? error.message : String(error)})`;
  }
}

export function observeParts(
  parts: readonly Part[],
  fs: Fs,
  { cwd, choices }: { readonly cwd: AbsolutePath; readonly choices: ReadonlyMap<string, string> },
): Observation {
  const cache = new Map<string, string | undefined>();
  const textOf = (path: string): string | undefined => {
    if (!cache.has(path)) cache.set(path, fileText(fs, cwd, path));
    return cache.get(path);
  };
  const links = (path: string): string | undefined => linkText(fs, cwd, path);
  const currentOf = ({ locator }: Part): string | undefined =>
    locator.kind === 'yaml' ? choices.get(locator.pointer) : partText(locator, textOf, links);
  return { currents: new Map(parts.map((part) => [part.key, currentOf(part)])), textOf };
}
