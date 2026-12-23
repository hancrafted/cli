import fs from 'node:fs';
import http from 'node:http';
const [port, log] = process.argv.slice(2);
http
  .createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const names = [...body.toString('latin1').matchAll(/claude_code\.[a-z_.]+/g)].map((m) => m[0]);
      fs.appendFileSync(
        log,
        JSON.stringify({ t: Date.now(), url: req.url, bytes: body.length, hex: body.toString('hex'), names }) + '\n',
      );
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{}');
    });
  })
  .listen(Number(port), '127.0.0.1');
