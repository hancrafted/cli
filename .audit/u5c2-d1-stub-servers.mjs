import fs from 'node:fs';
import http from 'node:http';

const [apiPort, otlpPort, folder] = process.argv.slice(2);
const usage = { input_tokens: 5, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };

function answer(response, request) {
  const message = { id: 'msg_stub', type: 'message', role: 'assistant', model: request.model ?? 'stub', content: [], stop_reason: null, stop_sequence: null, usage };
  if (request.stream !== true) {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ...message, content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }));
    return;
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const events = [
    ['message_start', { type: 'message_start', message }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok' } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }],
    ['message_stop', { type: 'message_stop' }],
  ];
  for (const [event, data] of events) response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  response.end();
}

function collect(request, done) {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => done(Buffer.concat(chunks)));
}

http
  .createServer((request, response) => {
    collect(request, (body) => {
      fs.appendFileSync(`${folder}/api.log`, `${request.method} ${request.url}\n`);
      if (request.method === 'POST' && request.url.startsWith('/v1/messages') && !request.url.includes('count_tokens')) {
        answer(response, JSON.parse(body.toString('utf8') || '{}'));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(request.url.includes('count_tokens') ? '{"input_tokens":5}' : '{}');
    });
  })
  .listen(Number(apiPort), '127.0.0.1');

http
  .createServer((request, response) => {
    collect(request, (body) => {
      fs.appendFileSync(`${folder}/otlp.hex`, `${body.toString('hex')}\n`);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{}');
    });
  })
  .listen(Number(otlpPort), '127.0.0.1');
