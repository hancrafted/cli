import { connect, createServer, type Server, type Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import type { Dial, ModelProxy } from './isolation.types.ts';
import { startModelProxy } from './model-proxy.impure.ts';

const access = { hosts: ['model.invalid'], signInHosts: ['signin.invalid'] };

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function listening(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port));
  });
}

async function proxyToEcho(): Promise<{ proxy: ModelProxy; dialled: string[] }> {
  const echo = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    socket.pipe(socket);
  });
  const port = await listening(echo);
  const dialled: string[] = [];
  const dial: Dial = (host, hostPort) => {
    dialled.push(`${host}:${hostPort}`);
    return connect(port, '127.0.0.1');
  };
  const proxy = await startModelProxy(access, dial);
  cleanups.push(
    () => echo.close(),
    () => proxy.close(),
  );
  return { proxy, dialled };
}

function send(proxy: ModelProxy, request: string): Promise<{ socket: Socket; reply: string }> {
  return new Promise((resolve, reject) => {
    const socket = connect(proxy.port, '127.0.0.1', () => socket.write(request));
    cleanups.push(() => socket.destroy());
    socket.once('data', (data) => resolve({ socket, reply: data.toString().split('\r\n')[0] ?? '' }));
    socket.on('error', reject);
  });
}

const tunnelTo = (proxy: ModelProxy, authority: string) =>
  send(proxy, `CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`);

const echoed = (socket: Socket, text: string): Promise<string> =>
  new Promise((resolve) => {
    socket.once('data', (data) => resolve(data.toString()));
    socket.write(text);
  });

const closed = (socket: Socket): Promise<boolean> =>
  new Promise((resolve) => {
    if (socket.destroyed) resolve(true);
    socket.once('close', () => resolve(true));
  });

describe('success cases', () => {
  it('carries bytes to an allowed host on port 443', async () => {
    // ARRANGE
    const { proxy, dialled } = await proxyToEcho();
    const text = 'question';
    // ACT
    const { socket, reply } = await tunnelTo(proxy, 'model.invalid:443');
    const answer = await echoed(socket, text);
    // ASSERT
    expect([reply, answer, dialled]).toEqual(['HTTP/1.1 200 Connection Established', text, ['model.invalid:443']]);
  });

  it('opens a sign-in host while no model host was reached', async () => {
    // ARRANGE
    const { proxy } = await proxyToEcho();
    // ACT
    const { reply } = await tunnelTo(proxy, 'signin.invalid:443');
    // ASSERT
    expect(reply).toBe('HTTP/1.1 200 Connection Established');
  });
});

describe('failure cases', () => {
  it('answers 403 to another host and another port, dials nothing and records both', async () => {
    // ARRANGE
    const { proxy, dialled } = await proxyToEcho();
    // ACT
    const other = await tunnelTo(proxy, 'api.github.com:443');
    const port = await tunnelTo(proxy, 'model.invalid:22');
    // ASSERT
    expect([other.reply, port.reply, dialled]).toEqual(['HTTP/1.1 403 Forbidden', 'HTTP/1.1 403 Forbidden', []]);
    expect(proxy.refusedConnections()).toEqual(['CONNECT api.github.com:443', 'CONNECT model.invalid:22']);
  });

  it('answers 403 to a plain HTTP request, even for an allowed host, and records no path', async () => {
    // ARRANGE
    const { proxy, dialled } = await proxyToEcho();
    const request = 'GET http://model.invalid/secret?q=1 HTTP/1.1\r\nHost: model.invalid\r\n\r\n';
    // ACT
    const { reply } = await send(proxy, request);
    // ASSERT
    expect([reply, dialled, proxy.refusedConnections()]).toEqual(['HTTP/1.1 403 Forbidden', [], ['GET model.invalid']]);
  });

  it('closes the sign-in host for good at the first model connection, the open tunnel included', async () => {
    // ARRANGE
    const { proxy } = await proxyToEcho();
    const early = await tunnelTo(proxy, 'signin.invalid:443');
    // ACT
    await tunnelTo(proxy, 'model.invalid:443');
    const late = await tunnelTo(proxy, 'signin.invalid:443');
    // ASSERT
    await expect(closed(early.socket)).resolves.toBe(true);
    expect(late.reply).toBe('HTTP/1.1 403 Forbidden');
  });
});

describe('edge cases', () => {
  it('ends every tunnel on close and may be closed again', async () => {
    // ARRANGE
    const { proxy } = await proxyToEcho();
    const { socket } = await tunnelTo(proxy, 'model.invalid:443');
    // ACT
    await proxy.close();
    await proxy.close();
    // ASSERT
    await expect(closed(socket)).resolves.toBe(true);
    await expect(tunnelTo(proxy, 'model.invalid:443')).rejects.toThrow(/ECONNREFUSED/);
  });

  it('answers a second model connection like the first', async () => {
    // ARRANGE
    const { proxy } = await proxyToEcho();
    await tunnelTo(proxy, 'model.invalid:443');
    // ACT
    const { reply } = await tunnelTo(proxy, 'model.invalid:443');
    // ASSERT
    expect(reply).toBe('HTTP/1.1 200 Connection Established');
  });
});
