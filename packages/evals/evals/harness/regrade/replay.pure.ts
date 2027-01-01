import type { RunRow } from '../run-rows.types.ts';

export interface StoredResponse {
  readonly output: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly error?: string;
}

export interface CaseKey {
  readonly provider: string;
  readonly id?: string;
  readonly prompt: string;
  readonly vars: Readonly<Record<string, unknown>>;
}

export interface RegradeReplay {
  at(key: CaseKey, occurrence: number): StoredResponse | undefined;
}

const isBookkeepingVar = (name: string): boolean => name.startsWith('__');

const caseVarsText = (vars: Readonly<Record<string, unknown>>): string =>
  JSON.stringify(
    Object.entries(vars)
      .filter(([name]) => !isBookkeepingVar(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  );

const idKeyText = (provider: string, id: string, prompt: string): string => `${provider}\nid ${id}\n${prompt}`;

const varsKeyText = ({ provider, prompt, vars }: CaseKey): string => `${provider}\n${prompt}\n${caseVarsText(vars)}`;

const storedResponse = (row: RunRow): StoredResponse => ({
  output: row.output,
  metadata: row.metadata,
  ...(row.error === undefined ? {} : { error: row.error }),
});

function rowKeyText(row: RunRow): string | undefined {
  if (row.prompt === undefined || row.vars === undefined) return undefined;
  if (row.caseId !== undefined) return idKeyText(row.provider, row.caseId, row.prompt);
  return varsKeyText({ provider: row.provider, prompt: row.prompt, vars: row.vars });
}

export function replayOf(rows: readonly RunRow[]): RegradeReplay {
  const queues = new Map<string, StoredResponse[]>();
  for (const row of rows) {
    const key = rowKeyText(row);
    if (key !== undefined) queues.set(key, [...(queues.get(key) ?? []), storedResponse(row)]);
  }
  const queueOf = (key: CaseKey) =>
    (key.id === undefined ? undefined : queues.get(idKeyText(key.provider, key.id, key.prompt))) ??
    queues.get(varsKeyText(key));
  return { at: (key, occurrence) => queueOf(key)?.[occurrence] };
}
