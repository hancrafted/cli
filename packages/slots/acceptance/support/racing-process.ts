import { appendFileSync, existsSync, mkdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { slotPool } from '@hancrafted/slots';

const LONGEST_DELAY_MILLISECONDS = 5;
const HOLD_MILLISECONDS = 20;
const WHOLE_POOL = { kind: 'cpu', minimum: 4, maximum: 4 } as const;

const [folder = '', index = '0', grants = '0'] = process.argv.slice(2);
const testRunner = process.ppid;

function pause(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

let seed = Number(index) * 7919 + 17;

function pauseForSeededTime(): void {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  pause((seed / 2_147_483_648) * LONGEST_DELAY_MILLISECONDS);
}

function delayed<Result>(work: () => Result): Result {
  pauseForSeededTime();
  return work();
}

function useTheWholePool(): void {
  const inside = join(folder, 'inside');
  try {
    mkdirSync(inside);
  } catch {
    appendFileSync(join(folder, 'events'), 'overlap\n');
    return;
  }
  appendFileSync(join(folder, 'events'), 'alone\n');
  pause(HOLD_MILLISECONDS);
  rmdirSync(inside);
}

const ports = hostPorts({});
const { fs } = ports;
const slowFileSystem: typeof fs = {
  ...fs,
  read: (path) => delayed(() => fs.read(path)),
  list: (path) => delayed(() => fs.list(path)),
  write: (path, text, mode) => delayed(() => fs.write(path, text, mode)),
  rename: (from, to) => delayed(() => fs.rename(from, to)),
  remove: (path) => delayed(() => fs.remove(path)),
};
const machine = { ...ports.machine, cores: 16, stateDirectory: join(folder, 'state') as AbsolutePath };
const pool = slotPool({ ...ports, fs: slowFileSystem, machine }, { capacity: 4, pushReserve: 0 });
const place = folder as AbsolutePath;

writeFileSync(join(folder, `ready-${index}`), '');
while (!existsSync(join(folder, 'go'))) {
  if (process.ppid !== testRunner) process.exit(1);
  pause(1);
}
for (let grant = 0; grant < Number(grants); grant += 1) {
  const lease = await pool.acquire(WHOLE_POOL, { repo: place, worktree: place, label: `racer-${index}` });
  useTheWholePool();
  lease.release();
}
process.exit(0);
