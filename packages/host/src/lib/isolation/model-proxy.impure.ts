import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { connect, type Socket } from 'node:net';

import { connectionVerdict } from './connect-policy.pure.ts';
import type { AccessDescription, ConnectionVerdict, Dial, ModelProxy } from './isolation.types.ts';

type Hosts = Pick<AccessDescription, 'hosts' | 'signInHosts'>;

interface Upgrade {
  readonly client: Socket;
  readonly head: Buffer;
}

interface Traffic {
  readonly access: Hosts;
  readonly dial: Dial;
  readonly sockets: Set<Socket>;
  readonly signIn: Set<Socket>;
  readonly refused: Set<string>;
  modelReached: boolean;
}

const REFUSALS_KEPT = 100;

const AUTHORITY_CHARACTERS_KEPT = 200;

const dialHost: Dial = (host, port) => connect(port, host);

function record(traffic: Traffic, method: string, authority: string): void {
  if (traffic.refused.size >= REFUSALS_KEPT) return;
  traffic.refused.add(`${method} ${authority.slice(0, AUTHORITY_CHARACTERS_KEPT)}`);
}

function track(sockets: Set<Socket>, socket: Socket): void {
  sockets.add(socket);
  socket.on('error', () => socket.destroy());
  socket.on('close', () => sockets.delete(socket));
}

function splice(client: Socket, upstream: Socket, head: Buffer): void {
  client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  if (head.length > 0) upstream.write(head);
  upstream.pipe(client);
  client.pipe(upstream);
}

function open(traffic: Traffic, client: Socket, verdict: Extract<ConnectionVerdict, { host: string }>): Socket {
  if (verdict.kind === 'model') {
    traffic.modelReached = true;
    for (const socket of traffic.signIn) socket.destroy();
  }
  const upstream = traffic.dial(verdict.host, 443);
  track(traffic.sockets, upstream);
  if (verdict.kind === 'sign-in') {
    track(traffic.signIn, client);
    track(traffic.signIn, upstream);
  }
  upstream.on('close', () => client.destroy());
  client.on('close', () => upstream.destroy());
  return upstream;
}

function tunnel(traffic: Traffic, request: IncomingMessage, { client, head }: Upgrade): void {
  track(traffic.sockets, client);
  const authority = request.url ?? '';
  const verdict = connectionVerdict(traffic.access, traffic.modelReached, authority);
  if (verdict.kind === 'refused') {
    record(traffic, 'CONNECT', authority);
    client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  const upstream = open(traffic, client, verdict);
  upstream.once('connect', () => splice(client, upstream, head));
}

function refuseRequest(traffic: Traffic, request: IncomingMessage, response: ServerResponse): void {
  const target = URL.parse(request.url ?? '', 'http://unnamed');
  record(traffic, request.method ?? 'GET', target?.host ?? 'unreadable');
  response.writeHead(403, { connection: 'close' }).end();
}

export function startModelProxy(access: Hosts, dial: Dial = dialHost): Promise<ModelProxy> {
  const traffic: Traffic = {
    access,
    dial,
    sockets: new Set(),
    signIn: new Set(),
    refused: new Set(),
    modelReached: false,
  };
  const server = createServer((request, response) => refuseRequest(traffic, request, response));
  server.on('connect', (request, client: Socket, head: Buffer) => tunnel(traffic, request, { client, head }));
  let closed: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closed ??= new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
      for (const socket of traffic.sockets) socket.destroy();
    });
    return closed;
  };
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      resolve({ port, refusedConnections: () => [...traffic.refused], close });
    });
  });
}
