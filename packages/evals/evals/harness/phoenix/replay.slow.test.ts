import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import type { Span } from '../run-rows.types.ts';
import { replayToPhoenix } from './replay.ts';

interface Received {
  method: string | undefined;
  url: string | undefined;
  contentType: string | undefined;
  body: Buffer;
}

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

async function endpoint(status: number): Promise<{ url: string; received: Received[] }> {
  const received: Received[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received.push({
        method: request.method,
        url: request.url,
        contentType: request.headers['content-type'],
        body: Buffer.concat(chunks),
      });
      response.writeHead(status).end();
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, received };
}

const traceId = '0af7651916cd43dd8448eb211c80319c';
const spans: Span[] = [
  {
    traceId,
    spanId: 'b7ad6b7169203331',
    name: 'promptfoo provider',
    startTime: 1796859438737.25,
    endTime: 1796859438949.5,
    attributes: { 'service.name': 'promptfoo', 'promptfoo.test.index': 0 },
    statusCode: 1,
  },
  {
    traceId,
    spanId: 'c1d2e3f4a5b60718',
    parentSpanId: 'b7ad6b7169203331',
    name: 'claude_code.interaction',
    startTime: 1796859438800,
    endTime: 1796859438900,
    attributes: { 'service.name': 'claude-code', 'eval.run_id': 'a1b2c3d4' },
  },
];

describe('success cases', () => {
  it('posts the spans as OTLP protobuf to /v1/traces under the project named for the skill', async () => {
    // ARRANGE
    const { url, received } = await endpoint(200);
    const project = 'refine';

    // ACT
    const sent = await replayToPhoenix({ spans, project, url });

    // ASSERT
    expect(sent).toBe(spans.length);
    expect(received).toHaveLength(1);
    const [request] = received;
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('/v1/traces');
    expect(request?.contentType).toBe('application/x-protobuf');
    const body = request?.body ?? Buffer.alloc(0);
    for (const needle of [project, 'openinference.project.name', 'claude_code.interaction', 'promptfoo provider']) {
      expect(body.includes(Buffer.from(needle)), needle).toBe(true);
    }
    expect(body.includes(Buffer.from(traceId, 'hex'))).toBe(true);
    expect(body.includes(Buffer.from('b7ad6b7169203331', 'hex'))).toBe(true);
  });

  it('posts a long run in requests of at most 100 spans each, every span exactly once', async () => {
    // ARRANGE
    const { url, received } = await endpoint(200);
    const total = 250;
    const many: Span[] = Array.from({ length: total }, (_, index) => ({
      ...spans[1],
      spanId: index.toString(16).padStart(16, '0'),
      name: `span-${String(index).padStart(4, '0')}`,
    }));
    const requestLimit = 100;
    const expectedRequests = 3;

    // ACT
    const sent = await replayToPhoenix({ spans: many, project: 'refine', url });

    // ASSERT
    const namesPerRequest = received.map(
      (request) => many.filter((span) => request.body.includes(Buffer.from(span.name))).length,
    );
    expect(sent).toBe(total);
    expect(received).toHaveLength(expectedRequests);
    for (const count of namesPerRequest) expect(count).toBeLessThanOrEqual(requestLimit);
    expect(namesPerRequest.reduce((sum, count) => sum + count, 0)).toBe(total);
  });
});

describe('failure cases', () => {
  it('refuses a non-loopback endpoint before sending anything', async () => {
    // ARRANGE
    const url = 'https://phoenix.example.com';

    // ACT
    const replay = replayToPhoenix({ spans, project: 'refine', url });

    // ASSERT
    await expect(replay).rejects.toThrow(/loopback/);
  });

  it('fails with the status when Phoenix rejects the spans', async () => {
    // ARRANGE
    const { url } = await endpoint(415);

    // ACT
    const replay = replayToPhoenix({ spans, project: 'refine', url });

    // ASSERT
    await expect(replay).rejects.toThrow(/415/);
  });

  it('fails clearly when nothing listens, naming Phoenix and how to start it', async () => {
    // ARRANGE
    const url = 'http://127.0.0.1:9';

    // ACT
    const replay = replayToPhoenix({ spans, project: 'refine', url });

    // ASSERT
    await expect(replay).rejects.toThrow(/Phoenix.*phoenix\.sh start/);
  });
});

describe('edge cases', () => {
  it('sends nothing for a run without spans', async () => {
    // ARRANGE
    const { url, received } = await endpoint(200);

    // ACT
    const sent = await replayToPhoenix({ spans: [], project: 'refine', url });

    // ASSERT
    expect(sent).toBe(0);
    expect(received).toHaveLength(0);
  });

  it('keeps an attribute that is not a primitive as JSON text instead of dropping the span', async () => {
    // ARRANGE
    const { url, received } = await endpoint(200);
    const nested: Span = { ...spans[0], attributes: { 'promptfoo.vars': { message: 'idea: a tiny tool' } } };

    // ACT
    await replayToPhoenix({ spans: [nested], project: 'refine', url });

    // ASSERT
    expect(received[0]?.body.includes(Buffer.from('idea: a tiny tool'))).toBe(true);
  });
});
