import { isRecord } from '../guards.pure.ts';

/** What the provider answers for a case: a stored row's output and metadata, or its stored error. */
export interface StoredResponse {
  readonly output: string;
  readonly metadata: Record<string, unknown>;
  readonly error?: string;
}

/** What identifies a case's row in a run: the provider label (its id when it has none), the rendered prompt and the vars. */
export interface CaseKey {
  readonly provider: string;
  readonly prompt: string;
  readonly vars: Record<string, unknown>;
}

export interface Replay {
  /** The next stored row of this case (a case repeated three times has three), or undefined when none is left. */
  next(key: CaseKey): StoredResponse | undefined;
}

/** Run folders are `<timestamp>-<run id>`, so a plain sort puts the latest last. */
export function lastRunName(folders: readonly string[]): string {
  const latest = [...folders].sort().at(-1);
  if (latest === undefined) throw new Error('no run to re-grade; run `npm run evals -- <skill>` first');
  return latest;
}

/** A var that is a `file://` path in a stored row: promptfoo hands the provider its file text instead, and the agent never reads it, so it stays out of the key. */
const isFilePath = (value: unknown): boolean => typeof value === 'string' && value.startsWith('file://');

/** The vars a case sets; promptfoo adds `__`-prefixed bookkeeping vars (eval id, repeat index) during a run. */
const sortedVars = (vars: Record<string, unknown>, fileVars: ReadonlySet<string>): string =>
  JSON.stringify(
    Object.entries(vars)
      .filter(([name]) => !name.startsWith('__') && !fileVars.has(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  );

const keyText = ({ provider, prompt, vars }: CaseKey, fileVars: ReadonlySet<string>): string =>
  `${provider}\n${prompt}\n${sortedVars(vars, fileVars)}`;

const storedResponse = (row: Record<string, unknown>): StoredResponse => {
  const response = isRecord(row.response) ? row.response : {};
  return {
    output: typeof response.output === 'string' ? response.output : '',
    metadata: isRecord(response.metadata) ? response.metadata : {},
    ...(typeof row.error === 'string' ? { error: row.error } : {}),
  };
};

/** The case a stored row belongs to, or undefined for a row without a provider, prompt and vars. */
function caseOf(row: unknown, fileVars: ReadonlySet<string>): { key: string; response: StoredResponse } | undefined {
  if (!isRecord(row) || !isRecord(row.provider) || !isRecord(row.prompt) || !isRecord(row.vars)) return undefined;
  const key = keyText(
    { provider: String(row.provider.label ?? row.provider.id), prompt: String(row.prompt.raw), vars: row.vars },
    fileVars,
  );
  return { key, response: storedResponse(row) };
}

/** The names of the vars any stored row holds as a `file://` path. */
const fileVarNames = (rows: readonly unknown[]): Set<string> =>
  new Set(
    rows.flatMap((row) =>
      isRecord(row) && isRecord(row.vars)
        ? Object.entries(row.vars)
            .filter(([, value]) => isFilePath(value))
            .map(([name]) => name)
        : [],
    ),
  );

/** Reads the rows of a run's `promptfoo.json` into queues per case, in the order promptfoo wrote them. */
export function replayOf(saved: unknown): Replay {
  const rows = isRecord(saved) && isRecord(saved.results) ? saved.results.results : undefined;
  if (!Array.isArray(rows)) throw new Error('not promptfoo output: no results.results list');
  const queues = new Map<string, StoredResponse[]>();
  const fileVars = fileVarNames(rows);
  for (const stored of rows.map((row) => caseOf(row, fileVars))) {
    if (stored !== undefined) queues.set(stored.key, [...(queues.get(stored.key) ?? []), stored.response]);
  }
  return { next: (key) => queues.get(keyText(key, fileVars))?.shift() };
}
