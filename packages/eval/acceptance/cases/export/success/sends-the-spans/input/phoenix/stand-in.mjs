import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const LOOKED_FOR = ['greeter', 'first span', 'second span', 'the stored prompt', 'the stored reply'];
const received = join(import.meta.dirname, 'received.txt');

const server = createServer((request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const body = Buffer.concat(chunks).toString('latin1');
    const target = request.url.startsWith('http') ? request.url : `http://${request.headers.host}${request.url}`;
    const found = LOOKED_FOR.filter((text) => body.includes(text));
    appendFileSync(received, [`${request.method} ${target}`, ...found, ''].join('\n'));
    response.end();
  });
});
server.on('connect', (request, socket) => {
  socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
  server.emit('connection', socket);
});
server.listen(0, '127.0.0.1', () => writeFileSync(process.argv[2], `http://127.0.0.1:${server.address().port}`));
