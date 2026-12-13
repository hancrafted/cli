import type { RunRow } from '../run-rows.types.ts';

export interface StoredResponse {
  readonly output: string;
  readonly metadata: Record<string, unknown>;
  readonly error?: string;
}

export interface CaseKey {
  readonly provider: string;
  readonly id?: string;
  readonly prompt: string;
  readonly vars: Record<string, unknown>;
}

export interface RegradeReplay {
  next(key: CaseKey): StoredResponse | undefined;
}

export function lastRunName(folders: readonly string[]): string {
  const latest = [...folders].sort().at(-1);
  if (latest === undefined) throw new Error('no run to re-grade; run `npm run evals -- <skill>` first');
  return latest;
}

const isBookkeepingVar = (name: string): boolean => name.startsWith('__');

const caseVarsText = (vars: Record<string, unknown>): string =>
  JSON.stringify(
    Object.entries(vars)
      .filter(([name]) => !isBookkeepingVar(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  );

const idKeyText = (provider: string, id: string): string => `${provider}\nid ${id}`;

const varsKeyText = ({ provider, prompt, vars }: CaseKey): string => `${provider}\n${prompt}\n${caseVarsText(vars)}`;

const storedResponse = (row: RunRow): StoredResponse => ({
  output: row.output,
  metadata: row.metadata as Record<string, unknown>,
  ...(row.error === undefined ? {} : { error: row.error }),
});

const rowKeyText = (row: RunRow): string =>
  row.caseId === undefined
    ? varsKeyText({ provider: row.provider, prompt: row.prompt, vars: row.vars as Record<string, unknown> })
    : idKeyText(row.provider, row.caseId);

export function replayOf(rows: readonly RunRow[]): RegradeReplay {
  const queues = new Map<string, StoredResponse[]>();
  for (const row of rows) {
    const key = rowKeyText(row);
    queues.set(key, [...(queues.get(key) ?? []), storedResponse(row)]);
  }
  const queueOf = (key: CaseKey) =>
    (key.id === undefined ? undefined : queues.get(idKeyText(key.provider, key.id))) ?? queues.get(varsKeyText(key));
  return { next: (key) => queueOf(key)?.shift() };
}
