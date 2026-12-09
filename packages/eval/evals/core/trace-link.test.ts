import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { findTraceUrl } from './trace-link.ts';

const servers: Server[] = [];
afterEach(() => Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done)))));

function phoenix(replies: unknown[]): Promise<{ url: string; queries: string[] }> {
  const queries: string[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      queries.push(body);
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(replies[Math.min(queries.length - 1, replies.length - 1)]));
    });
  });
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${typeof address === 'object' && address !== null ? address.port : 0}`,
        queries,
      });
    });
  });
}

const sessionReply = {
  data: {
    getProjectSessionById: { project: { id: 'UHJvamVjdDoz' }, traces: { edges: [{ node: { traceId: 'abc123' } }] } },
  },
};
const noSession = { data: { getProjectSessionById: null } };

describe('findTraceUrl', () => {
  describe('success cases', () => {
    it('links a trace of the session by project id and trace id', async () => {
      // ARRANGE
      const { url } = await phoenix([sessionReply]);

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 1, delayMilliseconds: 0 });

      // ASSERT
      expect(link).toBe(`${url}/projects/UHJvamVjdDoz/traces/abc123`);
    });

    it('links the session trace with the most spans, not a short startup trace the CLI sends first', async () => {
      // ARRANGE
      const twoTraces = {
        data: {
          getProjectSessionById: {
            project: { id: 'UHJvamVjdDoz' },
            traces: {
              edges: [{ node: { traceId: 'startup', numSpans: 1 } }, { node: { traceId: 'agent', numSpans: 3 } }],
            },
          },
        },
      };
      const { url } = await phoenix([twoTraces]);
      const expected = `${url}/projects/UHJvamVjdDoz/traces/agent`;

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 1, delayMilliseconds: 0 });

      // ASSERT
      expect(link).toBe(expected);
    });

    it('asks Phoenix for the run id as the session id', async () => {
      // ARRANGE
      const { url, queries } = await phoenix([sessionReply]);

      // ACT
      await findTraceUrl('run-77', { phoenixUrl: url, attempts: 1, delayMilliseconds: 0 });

      // ASSERT
      expect(queries[0]).toContain('run-77');
    });

    it('retries while the spans are still arriving', async () => {
      // ARRANGE
      const { url, queries } = await phoenix([noSession, noSession, sessionReply]);

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 5, delayMilliseconds: 1 });

      // ASSERT
      expect(link).toContain('/traces/abc123');
      expect(queries).toHaveLength(3);
    });
  });

  describe('failure cases', () => {
    it('gives undefined when the session never shows up', async () => {
      // ARRANGE
      const { url, queries } = await phoenix([noSession]);

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 2, delayMilliseconds: 1 });

      // ASSERT
      expect(link).toBeUndefined();
      expect(queries).toHaveLength(2);
    });

    it('gives undefined when Phoenix is not running', async () => {
      // ARRANGE
      const { url } = await phoenix([sessionReply]);
      await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 1, delayMilliseconds: 0 });

      // ASSERT
      expect(link).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('gives undefined for a session with no traces yet', async () => {
      // ARRANGE
      const { url } = await phoenix([
        { data: { getProjectSessionById: { project: { id: 'p' }, traces: { edges: [] } } } },
      ]);

      // ACT
      const link = await findTraceUrl('run-1', { phoenixUrl: url, attempts: 1, delayMilliseconds: 0 });

      // ASSERT
      expect(link).toBeUndefined();
    });
  });
});
