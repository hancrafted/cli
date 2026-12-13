import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { MutexOwner } from '../pool/pool.types.ts';
import { mutexBroken } from '../pool/reclaim.pure.ts';
import { decodeMutexOwner, encode } from './record-codec.pure.ts';

const RETRY_MILLISECONDS = 15;
const OWNER_FILE = 'owner.json';

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;

type Lock = 'mutex' | 'break';

const BROKEN_BY_DEAD_OWNER: Readonly<Record<Lock, boolean>> = { mutex: true, break: false };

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

function pathOf(root: AbsolutePath, lock: Lock): AbsolutePath {
  return join(root, lock) as AbsolutePath;
}

function privateDirectory({ root, token }: Seat, lock: Lock, purpose: 'staging' | 'taken'): AbsolutePath {
  return join(root, `${lock}.${purpose}.${token}`) as AbsolutePath;
}

function ownerIn(ports: MutexPorts, directory: AbsolutePath): MutexOwner | undefined {
  const read = ports.fs.read(join(directory, OWNER_FILE) as AbsolutePath);
  return read.kind === 'text' ? decodeMutexOwner(read.text) : undefined;
}

function tryEnter(seat: Seat, lock: Lock): boolean {
  const { ports, root, token } = seat;
  const directory = pathOf(root, lock);
  if (ports.fs.kindOf(directory, false) !== undefined) return false;
  const staging = privateDirectory(seat, lock, 'staging');
  ports.fs.makeDirectory(staging, false);
  ports.fs.write(
    join(staging, OWNER_FILE) as AbsolutePath,
    encode({ pid: ports.proc.pid, acquiredAt: ports.clock.now(), token }),
  );
  if (ports.fs.rename(staging, directory) === 'renamed') return true;
  ports.fs.remove(staging);
  return false;
}

function stale({ ports, root }: Seat, lock: Lock): boolean {
  const directory = pathOf(root, lock);
  const owner = ownerIn(ports, directory);
  const alive = owner !== undefined && (!BROKEN_BY_DEAD_OWNER[lock] || ports.proc.isAlive(owner.pid));
  return mutexBroken({ owner, modifiedAt: ports.fs.modifiedAt(directory), alive }, ports.clock.now());
}

function discard(seat: Seat, lock: Lock): void {
  const taken = privateDirectory(seat, lock, 'taken');
  if (seat.ports.fs.rename(pathOf(seat.root, lock), taken) === 'renamed') seat.ports.fs.remove(taken);
}

function releaseIfCarrying(seat: Seat, lock: Lock): void {
  if (ownerIn(seat.ports, pathOf(seat.root, lock))?.token === seat.token) discard(seat, lock);
}

async function withBreakLock(seat: Seat, body: () => void): Promise<void> {
  while (!tryEnter(seat, 'break')) {
    if (stale(seat, 'break')) discard(seat, 'break');
    else await seat.ports.clock.sleep(RETRY_MILLISECONDS);
  }
  try {
    body();
  } finally {
    releaseIfCarrying(seat, 'break');
  }
}

async function enter(seat: Seat): Promise<void> {
  seat.ports.fs.makeDirectory(seat.root, false);
  while (!tryEnter(seat, 'mutex')) {
    if (!stale(seat, 'mutex')) await seat.ports.clock.sleep(RETRY_MILLISECONDS);
    else
      await withBreakLock(seat, () => {
        if (stale(seat, 'mutex')) discard(seat, 'mutex');
      });
  }
}

export async function withMutex<T>(ports: MutexPorts, root: AbsolutePath, body: () => T): Promise<T> {
  const seat: Seat = { ports, root, token: newToken(ports) };
  await enter(seat);
  try {
    return body();
  } finally {
    releaseIfCarrying(seat, 'mutex');
  }
}
