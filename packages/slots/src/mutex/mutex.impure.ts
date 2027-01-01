import { basename, join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { decodeMutexOwner, highestGeneration, mutexLitter, stagingName, trashName, vacant } from './lock-state.pure.ts';
import type { Generation, MutexOwner, MutexPorts } from './mutex.types.ts';

const RETRY_MILLISECONDS = 15;
const OWNER_FILE = 'owner.json';
const RELEASED_FILE = 'released';

interface Seat {
  readonly ports: MutexPorts;
  readonly folder: AbsolutePath;
  readonly token: string;
}

let tokensIssued = 0;

function uniqueToken(ports: MutexPorts): string {
  tokensIssued += 1;
  return `${ports.proc.pid}-${ports.clock.now()}-${tokensIssued}`;
}

const inFolder = ({ folder }: Seat, name: string | number): AbsolutePath => join(folder, String(name)) as AbsolutePath;

function highest(seat: Seat): number | undefined {
  return highestGeneration((seat.ports.fs.list(seat.folder) ?? []).map(({ name }) => name));
}

function ownerOf({ ports }: Seat, generation: AbsolutePath): MutexOwner | undefined {
  const read = ports.fs.read(join(generation, OWNER_FILE) as AbsolutePath);
  return read.kind === 'text' ? decodeMutexOwner(read.text) : undefined;
}

function generationAt(seat: Seat, number: number): Generation {
  const { fs, proc } = seat.ports;
  const path = inFolder(seat, number);
  const owner = ownerOf(seat, path);
  if (owner !== undefined) return { kind: 'held', owner, alive: proc.isAlive(owner.pid) };
  if (fs.kindOf(join(path, RELEASED_FILE) as AbsolutePath, false) !== undefined) return { kind: 'released' };
  return { kind: 'unreadable' };
}

const failedWith = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code;

function isGone({ ports, folder }: Seat, path: AbsolutePath): boolean {
  const entries = ports.fs.list(folder);
  return entries !== undefined && !entries.some(({ name }) => name === basename(path));
}

function writeOwnerUnlessGone(seat: Seat, staging: AbsolutePath): boolean {
  const { ports, token } = seat;
  const owner: MutexOwner = { pid: ports.proc.pid, acquiredAt: ports.clock.now(), token };
  try {
    ports.fs.write(join(staging, OWNER_FILE) as AbsolutePath, JSON.stringify(owner));
    return true;
  } catch (error) {
    if (isGone(seat, staging)) return false;
    throw error;
  }
}

function stage(seat: Seat): AbsolutePath | undefined {
  const { fs } = seat.ports;
  const staging = inFolder(seat, stagingName(seat.token));
  try {
    fs.makeDirectory(staging, false);
    return writeOwnerUnlessGone(seat, staging) ? staging : undefined;
  } catch (error) {
    fs.remove(staging);
    if (failedWith(error, 'ENOENT')) return undefined;
    throw error;
  }
}

function claim(seat: Seat, number: number): boolean {
  const staging = stage(seat);
  if (staging === undefined) return false;
  if (seat.ports.fs.rename(staging, inFolder(seat, number)) === 'renamed') return true;
  seat.ports.fs.remove(staging);
  return false;
}

function release(seat: Seat, number: number): void {
  const path = inFolder(seat, number);
  seat.ports.fs.rename(join(path, OWNER_FILE) as AbsolutePath, join(path, RELEASED_FILE) as AbsolutePath);
}

function releaseUnlessOutdated(seat: Seat, number: number): void {
  try {
    release(seat, number);
  } catch (error) {
    if ((highest(seat) ?? number) <= number) throw error;
  }
}

interface Watch {
  generation: number | undefined;
  waitedMilliseconds: number;
}

function topIsFree(seat: Seat, watch: Watch): boolean {
  const top = highest(seat);
  if (top !== watch.generation) Object.assign(watch, { generation: top, waitedMilliseconds: 0 });
  return top === undefined || vacant(generationAt(seat, top), watch.waitedMilliseconds);
}

async function enter(seat: Seat): Promise<number> {
  seat.ports.fs.makeDirectory(seat.folder, false);
  const watch: Watch = { generation: undefined, waitedMilliseconds: 0 };
  for (;;) {
    if (!topIsFree(seat, watch)) {
      await seat.ports.clock.sleep(RETRY_MILLISECONDS);
      watch.waitedMilliseconds += RETRY_MILLISECONDS;
      continue;
    }
    const next = (watch.generation ?? 0) + 1;
    if (!claim(seat, next)) continue;
    if (highest(seat) === next) return next;
    releaseUnlessOutdated(seat, next);
  }
}

function discardOrLeaveForNextSweep({ ports }: Seat, trash: AbsolutePath): void {
  try {
    ports.fs.remove(trash);
  } catch (error) {
    if (!failedWith(error, 'ENOTEMPTY')) throw error;
  }
}

function moveUnlessGone(seat: Seat, path: AbsolutePath, trash: AbsolutePath): boolean {
  try {
    return seat.ports.fs.rename(path, trash) === 'renamed';
  } catch (error) {
    if (isGone(seat, path)) return false;
    throw error;
  }
}

function sweep(seat: Seat, holding: number): void {
  const { fs, clock } = seat.ports;
  const now = clock.now();
  for (const { name } of fs.list(seat.folder) ?? []) {
    const path = inFolder(seat, name);
    if (!mutexLitter({ name, modifiedAt: fs.modifiedAt(path) }, holding, now)) continue;
    const trash = inFolder(seat, trashName(seat.token, name));
    if (moveUnlessGone(seat, path, trash)) discardOrLeaveForNextSweep(seat, trash);
  }
}

export async function withMutex<T>(ports: MutexPorts, root: AbsolutePath, body: () => T): Promise<T> {
  const seat: Seat = { ports, folder: join(root, 'mutex') as AbsolutePath, token: uniqueToken(ports) };
  const holding = await enter(seat);
  try {
    sweep(seat, holding);
    return body();
  } finally {
    releaseUnlessOutdated(seat, holding);
  }
}
