import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export const BROKEN_VERSION = '0.0.1';

interface LocalRelease {
  asset: string;
  bytes: Buffer;
  version: string;
}

const sumOf = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex');

function releaseFiles({ asset, bytes, version }: LocalRelease): Map<string, Buffer> {
  const scripts = ['install.sh', 'install.ps1'].map((name) => [name, readFileSync(`scripts/${name}`)] as const);
  const good = [...scripts, [asset, bytes], [`${asset}.sha256`, Buffer.from(`${sumOf(bytes)}  ${asset}\n`)]] as const;
  const broken = [
    [asset, bytes],
    [`${asset}.sha256`, Buffer.from(`${sumOf('other bytes')}  ${asset}\n`)],
  ] as const;
  const inFolder = (folder: string, files: readonly (readonly [string, Buffer])[]) =>
    files.map(([name, body]) => [`/${folder}/${name}`, body] as const);
  return new Map([
    ...inFolder('latest/download', good),
    ...inFolder(`download/v${version}`, good),
    ...inFolder(`download/v${BROKEN_VERSION}`, broken),
  ]);
}

export async function withLocalRelease(release: LocalRelease, use: (base: string) => Promise<void>): Promise<void> {
  const files = releaseFiles(release);
  const server = createServer((request, response) => {
    const body = files.get(request.url ?? '');
    response.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'application/octet-stream' });
    response.end(body);
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  try {
    await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
