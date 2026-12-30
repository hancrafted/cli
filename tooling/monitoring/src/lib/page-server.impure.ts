import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { PageOptions, PageServer } from './monitor.types.ts';
import { viewOf } from './page-view.pure.ts';

const LOOPBACK = '127.0.0.1';
const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

const timeOf = (at: number): string => new Date(at).toLocaleTimeString('en-GB');

interface Answer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

function answerTo({ url, headers }: IncomingMessage, { page, latest }: PageOptions): Answer {
  if (!LOCAL_HOST.test(headers.host ?? '')) return { status: 403, type: 'text/plain', body: 'Forbidden' };
  if (url === '/') return { status: 200, type: 'text/html; charset=utf-8', body: page };
  if (url === '/view') return { status: 200, type: 'application/json', body: JSON.stringify(viewOf(latest(), timeOf)) };
  return { status: 404, type: 'text/plain', body: 'Not found' };
}

function portOf(server: Server): number {
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('the page server has no port');
  return address.port;
}

export function servePage(options: PageOptions): Promise<PageServer> {
  const server = createServer((request, response) => {
    const { status, type, body } = answerTo(request, options);
    response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, LOOPBACK, () => {
      resolve({ url: `http://${LOOPBACK}:${portOf(server)}/`, close: () => void server.close() });
    });
  });
}
