import { basename, dirname, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { reasonOf } from '../command/reason-of.pure.ts';
import { isRecord } from '../config/shape.pure.ts';
import type { Holder, LockPorts, ResultLock } from './result-lock.types.ts';

const OWNER_FILE = 'owner.json';

const lockPath = (file: AbsolutePath, name: number | string): AbsolutePath => `${file}.lock-${name}` as AbsolutePath;

function numbersOf({ fs }: LockPorts, file: AbsolutePath): readonly number[] {
  const start = `${basename(file)}.lock-`;
  const names = (fs.list(dirname(file) as AbsolutePath) ?? []).map(({ name }) => name);
  return names
    .filter((name) => name.startsWith(start) && /^[1-9]\d*$/.test(name.slice(start.length)))
    .map((name) => Number(name.slice(start.length)));
}

function holderAt({ fs }: LockPorts, path: AbsolutePath): Holder | undefined {
  const read = fs.read(join(path, OWNER_FILE) as AbsolutePath);
  if (read.kind !== 'text') return undefined;
  try {
    const document: unknown = JSON.parse(read.text);
    if (!isRecord(document) || typeof document.pid !== 'number') return undefined;
    return { pid: document.pid, startedAt: typeof document.startedAt === 'string' ? document.startedAt : null };
  } catch {
    return undefined;
  }
}

function isGone({ proc }: LockPorts, { pid, startedAt }: Holder): boolean {
  if (!proc.isAlive(pid)) return true;
  const startsAt = proc.startTime(pid, 'UTC');
  return startedAt !== null && startsAt !== undefined && startsAt !== startedAt;
}

function refuseHeld(ports: LockPorts, file: AbsolutePath, number: number): void {
  const path = lockPath(file, number);
  const holder = holderAt(ports, path);
  if (holder === undefined && ports.fs.kindOf(path, false) === undefined) return;
  if (holder === undefined) throw new Error(`cannot read who works on ${file}; when no command does, remove ${path}`);
  if (isGone(ports, holder)) return;
  throw new Error(`another command, the process ${holder.pid}, works on ${file}; wait until it has ended`);
}

function staged(ports: LockPorts, file: AbsolutePath): AbsolutePath {
  const { fs, proc, machine } = ports;
  const staging = lockPath(file, `${proc.pid}-${machine.randomId()}`);
  const holder: Holder = { pid: proc.pid, startedAt: proc.startTime(proc.pid, 'UTC') ?? null };
  try {
    fs.makeDirectory(staging, false);
    fs.write(join(staging, OWNER_FILE) as AbsolutePath, JSON.stringify(holder));
    return staging;
  } catch (error) {
    throw new Error(`cannot write the result ${file}: ${reasonOf(error)}`, { cause: error });
  }
}

function claimed(ports: LockPorts, file: AbsolutePath, number: number): boolean {
  const staging = staged(ports, file);
  if (ports.fs.rename(staging, lockPath(file, number)) === 'renamed') return true;
  ports.fs.remove(staging);
  return false;
}

function taken(ports: LockPorts, file: AbsolutePath): AbsolutePath {
  const highest = Math.max(0, ...numbersOf(ports, file));
  if (highest > 0) refuseHeld(ports, file, highest);
  const number = highest + 1;
  const path = lockPath(file, number);
  if (!claimed(ports, file, number)) throw new Error(`another command has just started to work on ${file}`);
  if (numbersOf(ports, file).some((each) => each > number)) {
    ports.fs.remove(path);
    throw new Error(`another command has just started to work on ${file}`);
  }
  for (const each of numbersOf(ports, file)) if (each < number) ports.fs.remove(lockPath(file, each));
  return path;
}

export function resultLock(ports: LockPorts): ResultLock {
  let held: AbsolutePath | undefined;
  return {
    take(file) {
      held = taken(ports, ports.fs.realPath(file) ?? file);
    },
    release() {
      if (held !== undefined) ports.fs.remove(held);
      held = undefined;
    },
  };
}
