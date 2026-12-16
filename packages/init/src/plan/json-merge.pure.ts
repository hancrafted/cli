import { keepingLayout } from '../apply/keep-layout.pure.ts';
import { jsonPrinter } from '../update/json-pointer.pure.ts';
import type { Action, JsonObject, JsonValue } from './plan.types.ts';

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function mergeValue(existing: JsonValue | undefined, patch: JsonValue): JsonValue {
  if (isObject(existing) && isObject(patch)) return mergeObjects(existing, patch);
  if (Array.isArray(existing) && Array.isArray(patch)) {
    const known = new Set(existing.map((v) => JSON.stringify(v)));
    return [...existing, ...patch.filter((v) => !known.has(JSON.stringify(v)))];
  }
  return patch;
}

export function mergeObjects(existing: JsonObject, patch: JsonObject): JsonObject {
  const merged: JsonObject = { ...existing };
  for (const [key, value] of Object.entries(patch)) merged[key] = mergeValue(existing[key], value);
  return merged;
}

const without = (object: JsonObject, keys: readonly string[]): JsonObject =>
  Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));

export function mergeJsonText(existing: string | undefined, action: Extract<Action, { kind: 'mergeJson' }>): string {
  const { patch, path: label, replacing = {} } = action;
  const removed = Object.keys(replacing).filter((key) => !Object.hasOwn(patch, key));
  const merge = (body: string | undefined): string => {
    let base: JsonValue = {};
    if (body?.trim()) {
      try {
        base = JSON.parse(body) as JsonValue;
      } catch (cause) {
        throw new Error(`${label}: existing file is not valid JSON, refusing to merge into it`, { cause });
      }
    }
    if (!isObject(base)) throw new Error(`${label}: existing JSON is not an object, refusing to merge into it`);
    return jsonPrinter(body, base)(without(mergeObjects(base, patch), removed));
  };
  return existing?.trim() ? keepingLayout(existing, merge) : merge(undefined);
}
