import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const [, , addressFile, status] = process.argv;
const received = join(import.meta.dirname, 'received.txt');

const VARINT = 0;
const EIGHT_BYTES = 1;
const LENGTH = 2;
const FOUR_BYTES = 5;

function varintAt(bytes, start) {
  let value = 0n;
  for (let at = start, shift = 0n; ; at += 1, shift += 7n) {
    value |= BigInt(bytes[at] & 0x7f) << shift;
    if (bytes[at] < 0x80) return [value, at + 1];
  }
}

function fieldsOf(bytes) {
  const fields = {};
  for (let at = 0; at < bytes.length; ) {
    const [key, start] = varintAt(bytes, at);
    const kind = Number(key & 7n);
    let value;
    if (kind === VARINT) [value, at] = varintAt(bytes, start);
    else if (kind === EIGHT_BYTES || kind === FOUR_BYTES) {
      at = start + (kind === EIGHT_BYTES ? 8 : 4);
      value = bytes.subarray(start, at);
    } else if (kind === LENGTH) {
      const [length, from] = varintAt(bytes, start);
      at = from + Number(length);
      value = bytes.subarray(from, at);
    } else throw new Error(`the request holds a field of the unknown kind ${kind}`);
    (fields[key >> 3n] ??= []).push(value);
  }
  return fields;
}

const each = (bytes, field) => fieldsOf(bytes)[field] ?? [];

function valueOf(bytes) {
  const { 1: text, 2: truth, 3: whole, 4: fraction } = fieldsOf(bytes);
  if (text) return text[0].toString();
  if (truth) return String(truth[0] === 1n);
  return whole ? String(whole[0]) : String(fraction?.[0].readDoubleLE());
}

const attributesIn = (bytes, field) =>
  each(bytes, field).map((pair) => {
    const { 1: key, 2: value } = fieldsOf(pair);
    return [key[0].toString(), valueOf(value[0])];
  });

const milliseconds = ([bytes]) => Number(bytes.readBigUInt64LE() / 1_000_000n);

function shownSpan(bytes, resource) {
  const { 1: trace, 2: id, 4: parent, 5: name, 7: start, 8: end } = fieldsOf(bytes);
  const status = each(bytes, 15).map((part) => fieldsOf(part)[3]?.[0] ?? 0n);
  return [
    `span: ${name[0]}`,
    `  trace: ${trace[0].toString('hex')}`,
    `  id: ${id[0].toString('hex')}`,
    `  parent: ${parent?.[0].toString('hex') || 'none'}`,
    `  milliseconds: ${milliseconds(start)} to ${milliseconds(end)}`,
    `  status: ${status}`,
    ...[...resource, ...attributesIn(bytes, 9)].map(([key, value]) => `  ${key}: ${value}`),
  ];
}

const shownRequest = (body) =>
  each(body, 1).flatMap((part) => {
    const resource = each(part, 1).flatMap((bytes) => attributesIn(bytes, 1));
    return each(part, 2).flatMap((scope) => each(scope, 2).flatMap((span) => shownSpan(span, resource)));
  });

const server = createServer((request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const target = request.url.startsWith('http') ? request.url : `http://${request.headers.host}${request.url}`;
    const lines = [`${request.method} ${target}`, ...shownRequest(Buffer.concat(chunks)), ''];
    if (status === '200') appendFileSync(received, lines.join('\n'));
    response.writeHead(Number(status)).end();
  });
});
server.on('connect', (request, socket) => {
  socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
  server.emit('connection', socket);
});
server.listen(0, '127.0.0.1', () => writeFileSync(addressFile, `http://127.0.0.1:${server.address().port}`));
