import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { MutexOwner } from '../pool/pool.types.ts';
import { mutexBroken } from '../pool/reclaim.pure.ts';
import { decodeMutexOwner, encode } from './record-codec.pure.ts';

const RETRY_MILLISECONDS = 15;
const OWNER_FILE = 'owner.json';

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;

interface Judgement {
  readonly token: string | undefined;
}

interface Seat {
  readonly ports: MutexPorts;
  readonly root: AbsolutePath;
  readonly token: string;
}

let tokensIssued = 0;

function newToken(ports: MutexPorts): string {
  tokensIssued += 1;
  return `${ports.proc.pid}-${ports.clock.now()}-${tokensIssued}`;
}

function mutexOf(root: AbsolutePath): AbsolutePath {
  return join(root, 'mutex') as AbsolutePath;
}

function privateDirectory(root: AbsolutePath, purpose: string, token: string): AbsolutePath {
  return join(root, `mutex.${purpose}.${token}`) as AbsolutePath;
}

function ownerIn(ports: MutexPorts, directory: AbsolutePath): MutexOwner | undefined {
  const read = ports.fs.read(join(directory, OWNER_FILE) as AbsolutePath);
  return read.kind === 'text' ? decodeMutexOwner(read.text) : undefined;
}

function tryEnter({ ports, root, token }: Seat): boolean {
  const directory = mutexOf(root);
  if (ports.fs.kindOf(directory, false) !== undefined) return false;
  const staging = privateDirectory(root, 'staging', token);
  ports.fs.makeDirectory(staging, false);
  ports.fs.write(
    join(staging, OWNER_FILE) as AbsolutePath,
    encode({ pid: ports.proc.pid, acquiredAt: ports.clock.now(), token }),
  );
  if (ports.fs.rename(staging, directory) === 'renamed') return true;
  ports.fs.remove(staging);
  return false;
}

function judge({ ports, root }: Seat): Judgement | undefined {
  const directory = mutexOf(root);
  const owner = ownerIn(ports, directory);
  const alive = owner !== undefined && ports.proc.isAlive(owner.pid);
  const broken = mutexBroken({ owner, modifiedAt: ports.fs.modifiedAt(directory), alive }, ports.clock.now());
  return broken ? { token: owner?.token } : undefined;
}

function discardIfCarrying({ ports, root, token }: Seat, expected: Judgement): void {
  const directory = mutexOf(root);
  const taken = privateDirectory(root, 'taken', token);
  if (ports.fs.rename(directory, taken) !== 'renamed') return;
  if (ownerIn(ports, taken)?.token === expected.token) {
    ports.fs.remove(taken);
    return;
  }
  if (ports.fs.rename(taken, directory) !== 'renamed') ports.fs.remove(taken);
}

async function enter(seat: Seat): Promise<void> {
  seat.ports.fs.makeDirectory(seat.root, false);
  while (!tryEnter(seat)) {
    const stale = judge(seat);
    if (stale === undefined) await seat.ports.clock.sleep(RETRY_MILLISECONDS);
    else discardIfCarrying(seat, stale);
  }
}

export async function withMutex<T>(ports: MutexPorts, root: AbsolutePath, body: () => T): Promise<T> {
  const seat: Seat = { ports, root, token: newToken(ports) };
  await enter(seat);
  try {
    return body();
  } finally {
    discardIfCarrying(seat, { token: seat.token });
  }
}
