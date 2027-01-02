import { partKey, relPath } from './locator.pure.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { BlockComment, Locator, Part, PartKey, RelPath } from './part.types.ts';

const unescaped = (text: string): string => text.replaceAll('%3D', '=').replaceAll('%23', '#').replaceAll('%25', '%');

function itemLocator(path: RelPath, selector: string): Locator | undefined {
  const [pointer, item] = selector.split('=');
  return item === undefined
    ? undefined
    : { kind: 'jsonItem', path, pointer: unescaped(pointer), item: unescaped(item) };
}

const commentOf = (path: RelPath, recorded: Recorded): BlockComment => {
  if (recorded.policy !== 'kept' && recorded.comment !== undefined) return recorded.comment;
  return path.endsWith('.md') ? 'html' : 'hash';
};

function blockLocator(path: RelPath, selector: string, recorded: Recorded): Locator {
  return { kind: 'block', path, name: unescaped(selector), comment: commentOf(path, recorded) };
}

function inFileLocator(
  kind: string,
  path: RelPath,
  { selector, recorded }: { selector: string | undefined; recorded: Recorded },
): Locator | undefined {
  if (selector === undefined) return undefined;
  if (kind === 'json' || kind === 'yaml') return { kind, path, pointer: unescaped(selector) };
  if (kind === 'line') return { kind, path, line: unescaped(selector) };
  if (kind === 'jsonItem') return itemLocator(path, selector);
  return kind === 'block' ? blockLocator(path, selector, recorded) : undefined;
}

function locatorOfKey(key: string, recorded: Recorded): Locator | undefined {
  const colon = key.indexOf(':');
  const kind = key.slice(0, colon);
  const [place, selector] = key.slice(colon + 1).split('#');
  if (kind === 'skill') return { kind, name: unescaped(place) };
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

export function withoutHandedOff(manifest: Manifest, handedOff: ReadonlySet<PartKey>): Manifest {
  const kept = Object.entries(manifest.parts).filter(([key]) => !handedOff.has(key as PartKey));
  return { ...manifest, parts: Object.fromEntries(kept) };
}
