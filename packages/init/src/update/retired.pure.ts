import type { Manifest } from './manifest.types.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator, Part, RelPath } from './part.types.ts';

const unescaped = (text: string): string => text.replaceAll('%3D', '=').replaceAll('%23', '#').replaceAll('%25', '%');

function itemLocator(path: RelPath, selector: string): Locator | undefined {
  const [pointer, item] = selector.split('=');
  return item === undefined
    ? undefined
    : { kind: 'jsonItem', path, pointer: unescaped(pointer), item: unescaped(item) };
}

function inFileLocator(kind: string, path: RelPath, selector: string | undefined): Locator | undefined {
  if (selector === undefined) return undefined;
  if (kind === 'json') return { kind, path, pointer: unescaped(selector) };
  if (kind === 'line') return { kind, path, line: unescaped(selector) };
  if (kind === 'jsonItem') return itemLocator(path, selector);
  if (kind !== 'block') return undefined;
  return { kind, path, name: unescaped(selector), comment: path.endsWith('.md') ? 'html' : 'hash' };
}

function locatorOfKey(key: string): Locator | undefined {
  const colon = key.indexOf(':');
  const kind = key.slice(0, colon);
  const [place, selector] = key.slice(colon + 1).split('#');
  const path = relPath(unescaped(place));
  if (kind === 'file' || kind === 'link') return { kind, path };
  return inFileLocator(kind, path, selector);
}

export function retiredParts(manifest: Manifest, shipped: readonly Part[]): Part[] {
  const known = new Set(shipped.map((part) => part.key));
  return Object.entries(manifest.parts).flatMap(([key, recorded]) => {
    if (known.has(key as Part['key'])) return [];
    const locator = locatorOfKey(key);
    if (locator === undefined || partKey(locator) !== key) return [];
    const policy = recorded.policy === 'kept' ? 'tool' : recorded.policy;
    return [{ key: key as Part['key'], locator, policy, shipped: { retired: true } } satisfies Part];
  });
}
