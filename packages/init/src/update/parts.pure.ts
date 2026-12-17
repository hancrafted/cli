import { SKILL_MARKDOWN_CONFIG_PATH } from '../integrations/skill-markdown-config.pure.ts';
import { mergeObjects } from '../plan/json-merge.pure.ts';
import type { Action, JsonObject, JsonValue } from '../plan/plan.types.ts';
import { devDependencyParts } from './devdeps.pure.ts';
import { pointerSegment } from './json-pointer.pure.ts';
import { LOCK_FILE, partKey, relPath } from './locator.pure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Locator, Part, PartKey, Policy } from './part.types.ts';

const CONFIG_FILE = relPath('harness.config.json');

const isPerSkillConfig = (path: string): boolean =>
  path.startsWith('skills/') && path.endsWith(`/${SKILL_MARKDOWN_CONFIG_PATH}`);

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const partOf = (locator: Locator, policy: Policy, text: string): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped: { text },
});

function leavesOf(path: string, value: JsonValue, pointer: string): Part[] {
  const at = relPath(path);
  if (isObject(value)) {
    return Object.entries(value).flatMap(([key, item]) => leavesOf(path, item, `${pointer}/${pointerSegment(key)}`));
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) =>
      typeof item === 'string' ? [partOf({ kind: 'jsonItem', path: at, pointer, item }, 'union', item)] : [],
    );
  }
  return [partOf({ kind: 'json', path: at, pointer }, 'tool', JSON.stringify(value))];
}

function mergedPatches(actions: readonly Action[]): Map<string, JsonObject> {
  const patches = new Map<string, JsonObject>();
  for (const action of actions) {
    if (action.kind === 'mergeJson')
      patches.set(action.path, mergeObjects(patches.get(action.path) ?? {}, action.patch));
    if (action.kind === 'mergePackageJson') {
      patches.set(
        'package.json',
        mergeObjects(patches.get('package.json') ?? {}, { scripts: action.patch.scripts ?? {} }),
      );
    }
  }
  return patches;
}

function lockSkills(contents: string): Part[] {
  const lock = JSON.parse(contents) as { skills: Record<string, JsonValue> };
  return Object.entries(lock.skills).map(([name, entry]) =>
    partOf({ kind: 'skill', name }, 'tool', JSON.stringify(entry)),
  );
}

const CHOICE_KEYS = ['integrations', 'oxlintRules', 'huskyHooks'];

function choiceParts(contents: string): Part[] {
  const config = JSON.parse(contents) as JsonObject;
  return CHOICE_KEYS.flatMap((key) =>
    key in config
      ? [partOf({ kind: 'json', path: CONFIG_FILE, pointer: `/${key}` }, 'union', JSON.stringify(config[key]))]
      : [],
  );
}

function writtenParts(action: Extract<Action, { kind: 'writeFile' }>): Part[] {
  if (isPerSkillConfig(action.path)) return [];
  const file = partOf(
    { kind: 'file', path: relPath(action.path) },
    action.overwrite ? 'tool' : 'seed',
    action.contents,
  );
  if (action.path === LOCK_FILE) return [file, ...lockSkills(action.contents)];
  return action.path === CONFIG_FILE ? [file, ...choiceParts(action.contents)] : [file];
}

function partsOfAction(action: Action): Part[] {
  switch (action.kind) {
    case 'writeFile':
      return writtenParts(action);
    case 'managedBlock': {
      const locator = {
        kind: 'block',
        path: relPath(action.path),
        name: action.name ?? '',
        comment: action.comment,
      } as const;
      return [partOf(locator, 'tool', action.body)];
    }
    case 'appendLines':
      return action.lines.map((line) => partOf({ kind: 'line', path: relPath(action.path), line }, 'union', line));
    case 'symlink':
      return [partOf({ kind: 'link', path: relPath(action.path) }, 'tool', action.target)];
    default:
      return [];
  }
}

export function partsOf(actions: readonly Action[], version: string): Part[] {
  const merged = [...mergedPatches(actions)].flatMap(([path, patch]) => leavesOf(path, patch, ''));
  const versionPart = partOf(
    { kind: 'json', path: CONFIG_FILE, pointer: '/hancraftedVersion' },
    'tool',
    JSON.stringify(version),
  );
  const unique = new Map<string, Part>();
  for (const part of [...actions.flatMap(partsOfAction), ...merged, ...devDependencyParts(actions), versionPart]) {
    if (!unique.has(part.key)) unique.set(part.key, part);
  }
  return nestParts([...unique.values()]);
}

function handedOffKeysOf(action: Extract<Action, { kind: 'handOff' }>): PartKey[] {
  const path = relPath(action.path);
  if (action.pointer !== undefined) return [partKey({ kind: 'json', path, pointer: action.pointer })];
  return [partKey({ kind: 'file', path }), partKey({ kind: 'link', path })];
}

export const handedOffKeys = (actions: readonly Action[]): ReadonlySet<PartKey> =>
  new Set(actions.flatMap((action) => (action.kind === 'handOff' ? handedOffKeysOf(action) : [])));
