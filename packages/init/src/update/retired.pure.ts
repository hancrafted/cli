import type { Manifest, Recorded } from './manifest.types.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { BlockComment, Locator, Part, RelPath } from './part.types.ts';

const unescaped = (text: string): string => text.replaceAll('%3D', '=').replaceAll('%23', '#').replaceAll('%25', '%');

function itemLocator(path: RelPath, selector: string): Locator | undefined {
  const [pointer, item] = selector.split('=');
  return item === undefined
    ? undefined
    : { kind: 'jsonItem', path, pointer: unescaped(pointer), item: unescaped(item) };
}

const LEFT_ALONE: BlockComment = 'hash';

function commentOf(path: RelPath, selector: string, recorded: Recorded): BlockComment {
  if (recorded.policy === 'kept') return LEFT_ALONE;
  if (recorded.comment === undefined) {
    throw new Error(`manifest: block:${path}#${selector} records no comment style, so update cannot remove it`);
  }
  return recorded.comment;
}

function blockLocator(path: RelPath, selector: string, recorded: Recorded): Locator {
  return { kind: 'block', path, name: unescaped(selector), comment: commentOf(path, selector, recorded) };
}

function inFileLocator(
  kind: string,
  path: RelPath,
  { selector, recorded }: { selector: string | undefined; recorded: Recorded },
): Locator | undefined {
  if (selector === undefined) return undefined;
  if (kind === 'json') return { kind, path, pointer: unescaped(selector) };
  if (kind === 'line') return { kind, path, line: unescaped(selector) };
  if (kind === 'jsonItem') return itemLocator(path, selector);
  return kind === 'block' ? blockLocator(path, selector, recorded) : undefined;
}

function locatorOfKey(key: string, recorded: Recorded): Locator | undefined {
  const colon = key.indexOf(':');
  const kind = key.slice(0, colon);
  const [place, selector] = key.slice(colon + 1).split('#');
  const path = relPath(unescaped(place));
  if (kind === 'file' || kind === 'link') return { kind, path };
  return inFileLocator(kind, path, { selector, recorded });
}

export function retiredParts(manifest: Manifest, shipped: readonly Part[]): Part[] {
  const known = new Set(shipped.map((part) => part.key));
  return Object.entries(manifest.parts).flatMap(([key, recorded]) => {
    if (known.has(key as Part['key'])) return [];
    const locator = locatorOfKey(key, recorded);
    if (locator === undefined || partKey(locator) !== key) return [];
    const policy = recorded.policy === 'kept' ? 'tool' : recorded.policy;
    return [{ key: key as Part['key'], locator, policy, shipped: { retired: true } } satisfies Part];
  });
}
