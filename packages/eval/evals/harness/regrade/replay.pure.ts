import { isRecord } from '../guards.pure.ts';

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

export interface Replay {
  next(key: CaseKey): StoredResponse | undefined;
}

export function lastRunName(folders: readonly string[]): string {
  const latest = [...folders].sort().at(-1);
  if (latest === undefined) throw new Error('no run to re-grade; run `npm run evals -- <skill>` first');
  return latest;
}

const RUN_ERROR = 2;

const isBookkeepingVar = (name: string): boolean => name.startsWith('__');

const caseVarsText = (vars: Record<string, unknown>): string =>
  JSON.stringify(
    Object.entries(vars)
      .filter(([name]) => !isBookkeepingVar(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  );

const idKeyText = (provider: string, id: string): string => `${provider}\nid ${id}`;

const varsKeyText = ({ provider, prompt, vars }: CaseKey): string => `${provider}\n${prompt}\n${caseVarsText(vars)}`;

const storedResponse = (row: Record<string, unknown>): StoredResponse => {
  const response = isRecord(row.response) ? row.response : {};
  return {
    output: typeof response.output === 'string' ? response.output : '',
    metadata: isRecord(response.metadata) ? response.metadata : {},
    ...(typeof row.error === 'string' && row.failureReason === RUN_ERROR ? { error: row.error } : {}),
  };
};

const storedCaseId = (row: Record<string, unknown>): string | undefined => {
  const metadata = isRecord(row.testCase) && isRecord(row.testCase.metadata) ? row.testCase.metadata : {};
  return typeof metadata.id === 'string' ? metadata.id : undefined;
};

function storedKeyText(row: unknown): string | undefined {
  if (!isRecord(row) || !isRecord(row.provider) || !isRecord(row.prompt) || !isRecord(row.vars)) return undefined;
  const provider = String(row.provider.label ?? row.provider.id);
  const id = storedCaseId(row);
  if (id !== undefined) return idKeyText(provider, id);
  return varsKeyText({ provider, prompt: String(row.prompt.raw), vars: row.vars });
}

export function replayOf(saved: unknown): Replay {
  const rows = isRecord(saved) && isRecord(saved.results) ? saved.results.results : undefined;
  if (!Array.isArray(rows)) throw new Error('not promptfoo output: no results.results list');
  const queues = new Map<string, StoredResponse[]>();
  for (const row of rows) {
    const key = storedKeyText(row);
    if (key !== undefined)
      queues.set(key, [...(queues.get(key) ?? []), storedResponse(row as Record<string, unknown>)]);
  }
  const queueOf = (key: CaseKey) =>
    (key.id === undefined ? undefined : queues.get(idKeyText(key.provider, key.id))) ?? queues.get(varsKeyText(key));
  return { next: (key) => queueOf(key)?.shift() };
}
