import type { GovernedPath, IntentRequirements, QueryResult } from './query.types.ts';

const PLACING_KEYS: ReadonlySet<string> = new Set(['field', 'presence', 'level', 'pattern', 'value', 'title']);

const INTENT_KEY = 'intent';

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function projectedList(nodes: readonly unknown[]): unknown {
  const kept = nodes.map(projected).filter((entry) => entry !== undefined);
  return kept.length === 0 ? undefined : kept;
}

function projectedRecord(node: Json): unknown {
  const placed: Json = {};
  let keeps = typeof node[INTENT_KEY] === 'string';
  for (const [key, value] of Object.entries(node)) {
    if (key === INTENT_KEY || PLACING_KEYS.has(key)) {
      placed[key] = value;
      continue;
    }
    const kept = projected(value);
    if (kept === undefined) continue;
    placed[key] = kept;
    keeps = true;
  }
  return keeps ? placed : undefined;
}

function projected(node: unknown): unknown {
  if (Array.isArray(node)) return projectedList(node);
  return isRecord(node) ? projectedRecord(node) : undefined;
}

export function intentsOf<TRequirements>(result: QueryResult<TRequirements>): QueryResult<IntentRequirements> {
  if (result.governance === 'invisible') return result;
  const governed: GovernedPath<IntentRequirements> = {
    ...result,
    modules: result.modules.map(({ module, rule, requirements }) => ({
      module,
      rule,
      requirements: (projected(requirements) ?? {}) as IntentRequirements,
    })),
  };
  return governed;
}
