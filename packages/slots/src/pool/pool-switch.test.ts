import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { cpu, owner } from '../fixtures/records.pure.ts';
import { leaseStore } from '../store/lease-store.impure.ts';
import { slotPool } from './slot-pool.impure.ts';

const root = '/state/slots' as AbsolutePath;
const offLine = (reason: string) =>
  `! the slot pool is off for this call, because it cannot write /state/slots (${reason})`;
const DENIED = offLine('EACCES: permission denied');
const HEARTBEAT_MILLISECONDS = 5_000;

const coded = (code: string): Error => Object.assign(new Error(`${code}, words of the system`), { code });

function replacementPool(ports: ReturnType<typeof memoryPorts>): SlotPool {
  const own = slotPool({ ...ports, machine: { ...ports.machine, stateDirectory: '/other' as AbsolutePath } }, LIMITS);
  return { ...own, snapshot: () => ({ bounded: false, capacity: 8, holders: [], waiting: [] }) };
}

const LIMITS = { capacity: 4, pushReserve: 0 };

function poolThatCanLoseItsFolder() {
  const base = memoryPorts({ cores: 8, isAlive: () => true });
  const failing: { code: string | undefined } = { code: undefined };
  const refuse = (path: string): void => {
    if (failing.code !== undefined && path.startsWith(root)) throw coded(failing.code);
  };
  const { fs } = base;
  const guarded: typeof fs = {
    ...fs,
    write: (path, ...rest) => (refuse(path), fs.write(path, ...rest)),
    remove: (path) => (refuse(path), fs.remove(path)),
    makeDirectory: (path, exclusive) => (refuse(path), fs.makeDirectory(path, exclusive)),
    rename: (from, to) => (refuse(from), fs.rename(from, to)),
  };
  const said: string[] = [];
  const pool = slotPool({ ...base, fs: guarded }, LIMITS, {
    pool: replacementPool(base),
    say: (line) => void said.push(line),
  });
  return { base, failing, said, pool, store: leaseStore(fs, root) };
}

const settled = () => new Promise((done) => setTimeout(done, 0));

describe('success cases', () => {
  it.each([
    ['EACCES', 'permission denied'],
    ['EPERM', 'operation not permitted'],
    ['EROFS', 'read-only file system'],
    ['ENOTDIR', 'not a directory'],
  ])('hands every request to the other pool and says so once after %s', async (code, words) => {
    // ARRANGE
    const { failing, pool, said } = poolThatCanLoseItsFolder();
    failing.code = code;
    // ACT
    const leases = await Promise.all([1, 2, 1].map((size) => pool.acquire(cpu(size, size), owner)));
    leases.forEach((lease) => lease.release());
    // ASSERT
    expect(leases.map((lease) => lease.cpu)).toEqual([1, 2, 1]);
    expect(pool.snapshot().bounded).toBe(false);
    expect(said).toEqual([offLine(`${code}: ${words}`)]);
  });

  it('says nothing and leaves no file behind when the folder can be written', async () => {
    // ARRANGE
    const { base, pool, said } = poolThatCanLoseItsFolder();
    // ACT
    const { bounded } = pool.snapshot();
    // ASSERT
    const files = ['leases', 'tickets', 'mutex'].flatMap((name) => base.fs.list(`${root}/${name}` as AbsolutePath));
    expect([bounded, files, said]).toEqual([true, [], []]);
  });
});

describe('failure cases', () => {
  it('keeps every other error an error', async () => {
    // ARRANGE
    const { failing, pool, said } = poolThatCanLoseItsFolder();
    failing.code = 'ENOSPC';
    // ACT
    const actual = pool.acquire(cpu(1, 1), owner);
    // ASSERT
    await expect(actual).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(said).toEqual([]);
  });

  it('keeps an error of the folder an error when nobody gives it another pool', async () => {
    // ARRANGE
    const base = memoryPorts({ cores: 8 });
    const fs = {
      ...base.fs,
      makeDirectory: () => {
        throw coded('EACCES');
      },
    };
    const pool = slotPool({ ...base, fs }, LIMITS);
    // ACT
    const actual = pool.acquire(cpu(1, 1), owner);
    // ASSERT
    await expect(actual).rejects.toMatchObject({ code: 'EACCES' });
  });
});

describe('edge cases', () => {
  it('releases a lease without an error after the folder was lost, and hands on the next request', async () => {
    // ARRANGE
    const { failing, pool, said } = poolThatCanLoseItsFolder();
    const lease = await pool.acquire(cpu(4, 4), owner);
    failing.code = 'EACCES';
    // ACT
    lease.release();
    const next = await pool.acquire(cpu(4, 4), owner);
    // ASSERT
    expect(next.cpu).toBe(4);
    expect(said).toEqual([DENIED]);
  });

  it('hands on a request that loses the folder itself, while the running lease goes on', async () => {
    // ARRANGE
    const { failing, pool, said } = poolThatCanLoseItsFolder();
    await pool.acquire(cpu(4, 4), owner);
    failing.code = 'EROFS';
    // ACT
    const next = await pool.acquire(cpu(2, 2), owner);
    // ASSERT
    expect(next.cpu).toBe(2);
    expect(said).toEqual([offLine('EROFS: read-only file system')]);
  });

  it('notices at a heartbeat that the folder is lost', async () => {
    // ARRANGE
    const { base, failing, pool, said } = poolThatCanLoseItsFolder();
    await pool.acquire(cpu(1, 1), owner);
    failing.code = 'EACCES';
    // ACT
    await base.clock.sleep(HEARTBEAT_MILLISECONDS);
    await settled();
    await settled();
    // ASSERT
    expect(said).toEqual([DENIED]);
  });

  it('gives no lease to a request that was called off while the folder was lost', async () => {
    // ARRANGE
    const { base, failing, pool } = poolThatCanLoseItsFolder();
    await pool.acquire(cpu(4, 4), owner);
    const callOff = new AbortController();
    const waiting = pool.acquire(cpu(1, 1), owner, callOff.signal);
    // ACT
    failing.code = 'EACCES';
    callOff.abort(new Error('called off'));
    await base.clock.sleep(0);
    // ASSERT
    await expect(waiting).rejects.toThrow('called off');
  });
});
