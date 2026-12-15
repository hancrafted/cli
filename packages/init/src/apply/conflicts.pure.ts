import { decide } from '../update/decide.pure.ts';
import { isDevDependency } from '../update/devdeps.pure.ts';
import { extract } from '../update/extract.pure.ts';
import { parseJsonObject } from '../update/json-pointer.pure.ts';
import { partKey, pathOf, relPath } from '../update/locator.pure.ts';
import type { Recorded } from '../update/manifest.types.ts';
import type { Digest, Locator, Part, PartKey } from '../update/part.types.ts';
import { mergedPatches, partsOf } from '../update/parts.pure.ts';
import { splitLayout } from '../update/text-layout.pure.ts';
import type { Action, JsonObject, JsonValue } from '../plan/plan.types.ts';
import type { ExistingAt } from './conflicts.types.ts';

const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1';

const NOT_TEXT = '(not text)';

const NOT_OUR_LINK = '(not our link)';

const show = (value: JsonValue): string => JSON.stringify(value);

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const digest = (text: string): Digest => text.replaceAll('\r\n', '\n') as Digest;

const pointerOf = (dotted: string): string =>
  `/${dotted
    .split('.')
    .map((segment) => segment.replaceAll('~', '~0').replaceAll('/', '~1'))
    .join('/')}`;

const unescaped = (segment: string): string => segment.replaceAll('~1', '/').replaceAll('~0', '~');

interface Candidate {
  readonly part: Part;
  readonly say: (current: string) => string;
}

interface Occupied {
  readonly path: string;
  readonly say: string;
}

interface Misfit {
  readonly keys: readonly string[];
  readonly current: JsonValue;
  readonly shipped: JsonValue;
}

interface Shown {
  readonly shipped: string;
  readonly current: string;
}

function valueLine(path: string, keys: readonly string[], { shipped, current }: Shown): string {
  if (path === 'package.json' && keys[0] === 'scripts' && keys.length === 2) {
    return `package.json: script "${keys[1]}" is ${current}, init would set ${shipped}`;
  }
  return `${path}: ${keys.join('.')} is ${current}, init would set ${shipped}`;
}

function sayOf(part: Part): (current: string) => string {
  const { locator } = part;
  if (locator.kind === 'json') {
    const shipped = 'text' in part.shipped ? part.shipped.text : '';
    const keys = locator.pointer.slice(1).split('/').map(unescaped);
    return (current) => valueLine(locator.path, keys, { shipped, current });
  }
  if (locator.kind === 'block') {
    const name = locator.name ? ` ${locator.name}` : '';
    const label = `harness:begin${name}..harness:end${name}`;
    return () => `${locator.path}: the ${label} block holds other text, init would replace it`;
  }
  return () => `${locator.kind === 'skill' ? locator.name : locator.path} exists`;
}

const targetOf = (action: Action): string | undefined =>
  action.kind === 'mergePackageJson' ? 'package.json' : 'path' in action ? action.path : undefined;

function seedOnlyFiles(actions: readonly Action[]): Set<string> {
  const edited = new Set(actions.filter((action) => action.kind !== 'writeFile').map(targetOf));
  return new Set(
    actions.flatMap((action) =>
      action.kind === 'writeFile' && !action.overwrite && !edited.has(action.path) ? [action.path] : [],
    ),
  );
}

const inFileOf = (locator: Locator, files: ReadonlySet<string>): boolean =>
  locator.kind !== 'file' && locator.kind !== 'skill' && files.has(pathOf(locator));

function candidatesOf(actions: readonly Action[], version: string): Candidate[] {
  const keptWhole = seedOnlyFiles(actions);
  return partsOf(actions, version)
    .filter((part) => !isDevDependency(part) && part.locator.kind !== 'skill' && !inFileOf(part.locator, keptWhole))
    .map((part): Candidate => ({ part, say: sayOf(part) }));
}

function occupiedOf(actions: readonly Action[]): Occupied[] {
  return actions.flatMap((action): Occupied[] => {
    if (action.kind === 'remove') return [{ path: action.path, say: `${action.path} exists and would be deleted` }];
    if (action.kind !== 'runCommand') return [];
    return (action.writes ?? []).map((path) => ({
      path,
      say: `${path} exists and \`${action.command}\` would rewrite it`,
    }));
  });
}

function misfitsOf(patch: JsonObject, document: JsonObject, keys: readonly string[] = []): Misfit[] {
  return Object.entries(patch).flatMap(([key, shipped]): Misfit[] => {
    if (!Object.hasOwn(document, key)) return [];
    const current = document[key];
    const at = [...keys, key];
    if (isObject(shipped) && isObject(current)) return misfitsOf(shipped, current, at);
    const differs = isObject(shipped) || (Array.isArray(shipped) && !Array.isArray(current));
    return differs ? [{ keys: at, current, shipped }] : [];
  });
}

function documentAt(path: string, existingAt: ExistingAt): JsonObject | undefined {
  const found = existingAt(path);
  if (found.kind !== 'text') return undefined;
  try {
    return parseJsonObject(splitLayout(found.text).body, path);
  } catch {
    return undefined;
  }
}

function misfitLines(actions: readonly Action[], existingAt: ExistingAt): string[] {
  return [...mergedPatches(actions)].flatMap(([path, patch]) => {
    const document = documentAt(path, existingAt);
    if (document === undefined) return [];
    return misfitsOf(patch, document).map(({ keys, current, shipped }) =>
      valueLine(path, keys, { shipped: show(shipped), current: show(current) }),
    );
  });
}

function placeholderBases(actions: readonly Action[]): Map<PartKey, Recorded> {
  const known = new Map<PartKey, Recorded>();
  const know = (locator: Locator, value: JsonValue): void => {
    known.set(partKey(locator), { policy: 'tool', digest: digest(show(value)) });
  };
  know({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/test' }, NPM_TEST_PLACEHOLDER);
  for (const action of actions) {
    if (action.kind !== 'mergeJson') continue;
    for (const [dotted, value] of Object.entries(action.replacing ?? {})) {
      know({ kind: 'json', path: relPath(action.path), pointer: pointerOf(dotted) }, value);
    }
  }
  return known;
}

function linkCurrent({ part }: Candidate, existingAt: ExistingAt): string | undefined {
  const target = 'text' in part.shipped ? part.shipped.text : undefined;
  const found = existingAt(pathOf(part.locator), target);
  if (found.kind === 'missing') return undefined;
  return found.kind === 'link' && found.ours ? target : NOT_OUR_LINK;
}

function currentOf(candidate: Candidate, existingAt: ExistingAt): string | undefined {
  const { locator } = candidate.part;
  if (locator.kind === 'link') return linkCurrent(candidate, existingAt);
  const found = existingAt(pathOf(locator));
  if (found.kind === 'missing') return undefined;
  return found.kind === 'text' ? extract(locator, found.text) : NOT_TEXT;
}

export function planConflicts(actions: readonly Action[], existingAt: ExistingAt, version: string): string[] {
  const bases = placeholderBases(actions);
  const judged = candidatesOf(actions, version).flatMap((candidate) => {
    const current = currentOf(candidate, existingAt);
    const decision = decide(candidate.part, { current, base: bases.get(candidate.part.key), force: 'off', digest });
    return decision.do === 'conflict' && current !== undefined ? [candidate.say(current)] : [];
  });
  const occupied = occupiedOf(actions).flatMap(({ path, say }) => (existingAt(path).kind === 'missing' ? [] : [say]));
  return [...new Set([...judged, ...misfitLines(actions, existingAt), ...occupied])];
}
