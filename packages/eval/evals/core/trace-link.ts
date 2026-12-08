import { setTimeout as sleep } from 'node:timers/promises';
import { isRecord } from './guards.pure.ts';

export interface TraceLookup {
  readonly phoenixUrl: string;
  readonly attempts?: number;
  readonly delayMilliseconds?: number;
}

const QUERY = `query($sessionId: String!) {
  getProjectSessionById(sessionId: $sessionId) {
    ... on ProjectSession { project { id } traces(first: 1) { edges { node { traceId } } } }
  }
}`;

function field(value: unknown, ...keys: string[]): unknown {
  return keys.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), value);
}

async function lookupOnce(runId: string, phoenixUrl: string): Promise<string | undefined> {
  const response = await fetch(`${phoenixUrl}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { sessionId: runId } }),
  });
  const session: unknown = field(await response.json(), 'data', 'getProjectSessionById');
  const projectId = field(session, 'project', 'id');
  const traceId = field(field(session, 'traces', 'edges'), '0', 'node', 'traceId');
  return typeof projectId === 'string' && typeof traceId === 'string'
    ? `${phoenixUrl}/projects/${projectId}/traces/${traceId}`
    : undefined;
}

export async function findTraceUrl(runId: string, lookup: TraceLookup): Promise<string | undefined> {
  const attempts = lookup.attempts ?? 10;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const link = await lookupOnce(runId, lookup.phoenixUrl);
      if (link !== undefined) return link;
    } catch {
      return undefined;
    }
    if (attempt < attempts) await sleep(lookup.delayMilliseconds ?? 1000);
  }
  return undefined;
}
