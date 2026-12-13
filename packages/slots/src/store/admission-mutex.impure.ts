import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { mutexBroken } from '../pool/reclaim.pure.ts';
import { decodeMutexOwner, encode } from './record-codec.pure.ts';

const RETRY_MILLISECONDS = 15;

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;

function mutexFiles(root: AbsolutePath): { directory: AbsolutePath; ownerFile: AbsolutePath } {
  const directory = join(root, 'mutex') as AbsolutePath;
  return { directory, ownerFile: join(directory, 'owner.json') as AbsolutePath };
}

function ownerOf(ports: MutexPorts, ownerFile: AbsolutePath) {
  const read = ports.fs.read(ownerFile);
  return read.kind === 'text' ? decodeMutexOwner(read.text) : undefined;
}

function broken(ports: MutexPorts, root: AbsolutePath): boolean {
  const { directory, ownerFile } = mutexFiles(root);
  const owner = ownerOf(ports, ownerFile);
  const alive = owner !== undefined && ports.proc.isAlive(owner.pid);
  return mutexBroken({ owner, modifiedAt: ports.fs.modifiedAt(directory), alive }, ports.clock.now());
}

async function enter(ports: MutexPorts, root: AbsolutePath): Promise<void> {
  const { directory, ownerFile } = mutexFiles(root);
  ports.fs.makeDirectory(root, false);
  while (ports.fs.makeDirectory(directory, true) === 'exists') {
    if (broken(ports, root)) ports.fs.remove(directory);
    else await ports.clock.sleep(RETRY_MILLISECONDS);
  }
  ports.fs.write(ownerFile, encode({ pid: ports.proc.pid, acquiredAt: ports.clock.now() }));
}

function leave(ports: MutexPorts, root: AbsolutePath): void {
  const { directory, ownerFile } = mutexFiles(root);
  if (ownerOf(ports, ownerFile)?.pid === ports.proc.pid) ports.fs.remove(directory);
}

export async function withMutex<T>(ports: MutexPorts, root: AbsolutePath, body: () => T): Promise<T> {
  await enter(ports, root);
  try {
    return body();
  } finally {
    leave(ports, root);
  }
}
