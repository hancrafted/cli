import { createServer } from 'node:http';
import { onTestFinished } from 'vitest';

export interface RecordingProxy {
  readonly address: string;
  readonly requests: { target: string; body: string }[];
}

export async function recordingProxy(): Promise<RecordingProxy> {
  const requests: RecordingProxy['requests'] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const path = request.url ?? '';
      const target = path.startsWith('http') ? path : `http://${request.headers.host}${path}`;
      requests.push({ target, body: Buffer.concat(chunks).toString('latin1') });
      response.end();
    });
  });
  server.on('connect', (_request, socket) => {
    socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
    server.emit('connection', socket);
  });
  await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const listening = server.address();
  const port = typeof listening === 'object' ? listening?.port : undefined;
  return { address: `http://127.0.0.1:${port}`, requests };
}
