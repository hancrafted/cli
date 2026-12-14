import type { JsonObject } from './plan.types.ts';

const NPM_INIT_DEFAULTS: JsonObject = { type: 'commonjs', main: 'index.js' };

export function npmPlaceholdersOf(manifest: JsonObject, javaScriptFiles: boolean): JsonObject {
  if (javaScriptFiles) return {};
  return Object.fromEntries(Object.entries(NPM_INIT_DEFAULTS).filter(([key, value]) => manifest[key] === value));
}
