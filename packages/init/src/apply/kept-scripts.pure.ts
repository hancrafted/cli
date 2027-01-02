import { mergeJsonText } from '../plan/json-merge.pure.ts';
import type { JsonObject } from '../plan/plan.types.ts';

function scriptsIn(manifest: string | undefined): JsonObject {
  try {
    return (JSON.parse(manifest ?? '{}') as { scripts?: JsonObject } | null)?.scripts ?? {};
  } catch {
    return {};
  }
}

export function withKeptScripts(before: string | undefined, after: string, names: readonly string[]): string {
  const now = scriptsIn(after);
  const changed = Object.entries(scriptsIn(before)).filter(
    ([name, script]) => names.includes(name) && now[name] !== script,
  );
  if (changed.length === 0) return after;
  return mergeJsonText(after, {
    kind: 'mergeJson',
    path: 'package.json',
    patch: { scripts: Object.fromEntries(changed) },
  });
}
