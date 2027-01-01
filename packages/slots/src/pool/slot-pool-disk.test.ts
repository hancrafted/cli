import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Lease, LeaseId, Ports, SlotPool } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';

import { cpu, owner } from '../fixtures/records.pure.ts';
import { leaseStore } from '../store/lease-store.impure.ts';
import { slotPool } from './slot-pool.impure.ts';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function diskPorts(): { ports: Ports; root: AbsolutePath } {
  const stateDirectory = realpathSync(mkdtempSync(join(tmpdir(), 'slots-disk-'))) as AbsolutePath;
  cleanups.push(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const real = nodePorts();
  return {
    ports: { ...real, machine: { ...real.machine, cores: 8, stateDirectory, cpuTimes: () => [] } },
    root: join(stateDirectory, 'slots') as AbsolutePath,
  };
}

function processSeeing(ports: Ports, idle: number): Ports {
  let tick = 0;
  const cpuTimes = () => {
    tick += 1_000;
    return [{ idle: tick * idle, busy: tick * (1 - idle) }];
  };
  return { ...ports, machine: { ...ports.machine, cores: 16, cpuTimes } };
}

async function filed(root: AbsolutePath, count: number): Promise<void> {
  const store = leaseStore(nodePorts().fs, root);
  while (store.tickets().length < count) await pause(5);
}

async function headNeverPassed(scenario: {
  holder: { pool: SlotPool; cpu: number };
  head: SlotPool;
  behind: SlotPool;
  root: AbsolutePath;
}): Promise<{ waitingWhenBehindGranted: number; headCpu: number }> {
  const { holder, head, behind, root } = scenario;
  const held = await holder.pool.acquire(cpu(holder.cpu, holder.cpu), owner);
  const giveUp = new AbortController();
  const heading = head.acquire(cpu(1, 4), owner, giveUp.signal);
  heading.catch(() => undefined);
  await filed(root, 1);
  const granted = await behind.acquire(cpu(1, 4), owner);
  const waitingWhenBehindGranted = leaseStore(nodePorts().fs, root).tickets().length;
  setTimeout(() => giveUp.abort(), 1_000);
  const headLease = await heading.catch(() => undefined);
  for (const lease of [held, granted, headLease]) lease?.release();
  return { waitingWhenBehindGranted, headCpu: headLease?.cpu ?? 0 };
}

function processAhead(ports: Ports, offsetMilliseconds: number, heartbeatMilliseconds: number): Ports {
  const clock = {
    ...ports.clock,
    now: () => (ports.clock.now() + offsetMilliseconds) as ReturnType<Ports['clock']['now']>,
    repeat: (_: number, task: () => void) => ports.clock.repeat(heartbeatMilliseconds, task),
  };
  return { ...ports, clock };
}

const heldCpu = (root: AbsolutePath): number =>
  leaseStore(nodePorts().fs, root)
    .leases()
    .reduce((sum, record) => sum + (record.holding.kind === 'cpu' ? record.holding.cpu : 0), 0);

const ticketIds = (root: AbsolutePath): LeaseId[] =>
  leaseStore(nodePorts().fs, root)
    .tickets()
    .map((ticket) => ticket.id);

const leaseIds = (root: AbsolutePath): LeaseId[] =>
  leaseStore(nodePorts().fs, root)
    .leases()
    .map((record) => record.id);

const leaseOf = (root: AbsolutePath, id: LeaseId) =>
  leaseStore(nodePorts().fs, root)
    .leases()
    .find((record) => record.id === id);

async function until(holds: () => boolean): Promise<void> {
  while (!holds()) await pause(5);
}

function holdMutex(ports: Ports, root: AbsolutePath): () => void {
  const generation = join(root, 'mutex', '1000000');
  mkdirSync(generation, { recursive: true });
  writeFileSync(
    join(generation, 'owner.json'),
    JSON.stringify({ pid: process.pid, acquiredAt: ports.clock.now(), token: 'other' }),
  );
  return () => renameSync(join(generation, 'owner.json'), join(generation, 'released'));
}

const heldGenerations = (root: AbsolutePath): string[] =>
  readdirSync(join(root, 'mutex')).filter((name) => existsSync(join(root, 'mutex', name, 'owner.json')));

function grantAsAnotherProcess(root: AbsolutePath, id: LeaseId, cpus: number): void {
  const { fs, clock } = nodePorts();
  const now = clock.now();
  const store = leaseStore(fs, root);
  store.putLease({
    id,
    pid: process.pid,
    owner,
    holding: { kind: 'cpu', cpu: cpus },
    grantedAt: now,
    heartbeatAt: now,
  });
  store.removeTicket(id);
}

async function reclaimedWhileRunning(
  ports: Ports,
  root: AbsolutePath,
  requests = { stalled: cpu(1, 4), successor: cpu(1, 4) },
): Promise<{ stalled: Lease; successor: Lease }> {
  const stalled = await slotPool(processAhead(ports, 0, 100), { capacity: 4, pushReserve: 2 }).acquire(
    requests.stalled,
    owner,
  );
  const successor = await slotPool(processAhead(ports, 61_000, 5_000), { capacity: 4, pushReserve: 2 }).acquire(
    requests.successor,
    owner,
  );
  await until(() => ticketIds(root).includes(stalled.id) || leaseOf(root, stalled.id) !== undefined);
  return { stalled, successor };
}

function jumpingClock(ports: Ports): { ports: Ports; jump: (offsetMilliseconds: number) => void } {
  let offset = 0;
  const now = () => (ports.clock.now() + offset) as ReturnType<Ports['clock']['now']>;
  const jump = (offsetMilliseconds: number) => {
    offset = offsetMilliseconds;
  };
  return { ports: { ...ports, clock: { ...ports.clock, now } }, jump };
}

function pausing(ports: Ports): { ports: Ports; nextPause: () => Promise<void> } {
  let paused = (): void => undefined;
  const sleep = (milliseconds: number) => {
    if (milliseconds >= 250) paused();
    return ports.clock.sleep(milliseconds);
  };
  const nextPause = () =>
    new Promise<void>((done) => {
      paused = done;
    });
  return { ports: { ...ports, clock: { ...ports.clock, sleep } }, nextPause };
}

function deadPid(): number {
  return spawnSync(process.execPath, ['-e', '']).pid;
}

const pause = (milliseconds: number) => new Promise<void>((done) => setTimeout(done, milliseconds));

describe('success cases', () => {
  describe('slotPool over a real directory', () => {
    it('makes a second pool on the same directory wait for the first and take the slots it releases', async () => {
      // ARRANGE
      const { ports } = diskPorts();
      const first = slotPool(ports, { capacity: 4, pushReserve: 2 });
      const second = slotPool(ports, { capacity: 4, pushReserve: 2 });
      const held = await first.acquire(cpu(1, 4), owner);
      setTimeout(() => held.release(), 300);
      // ACT
      const waited = await second.acquire(cpu(2, 4), owner);
      // ASSERT
      expect(held.cpu).toBe(4);
      expect(waited.cpu).toBe(4);
    });

    it('never lets concurrent requests hold more than the capacity at once', async () => {
      // ARRANGE
      const { ports } = diskPorts();
      const pool = slotPool(ports, { capacity: 4, pushReserve: 2 });
      const capacity = 4;
      let inUse = 0;
      let peak = 0;
      const hold = async (): Promise<void> => {
        const lease = await pool.acquire(cpu(2, 2), owner);
        inUse += lease.cpu;
        peak = Math.max(peak, inUse);
        await pause(10);
        inUse -= lease.cpu;
        lease.release();
      };
      // ACT
      await Promise.all(Array.from({ length: 8 }, hold));
      // ASSERT
      expect(peak).toBeLessThanOrEqual(capacity);
      expect(peak).toBeGreaterThan(0);
    });
  });
});

describe('failure cases', () => {
  describe('slotPool over a real directory', () => {
    it('reclaims a lease whose process has exited', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const now = ports.clock.now();
      const stale = {
        id: 'gone-1' as LeaseId,
        pid: deadPid(),
        owner,
        holding: { kind: 'cpu', cpu: 4 },
        grantedAt: now,
        heartbeatAt: now,
      } as const;
      leaseStore(ports.fs, root).putLease(stale);
      // ACT
      const lease = await slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(1, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
    });
  });
});

describe('edge cases', () => {
  describe('slotPool over a real directory', () => {
    it('breaks a mutex that a crashed process left behind', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const generation = join(root, 'mutex', '4');
      mkdirSync(generation, { recursive: true });
      const acquiredAt = ports.clock.now();
      writeFileSync(join(generation, 'owner.json'), JSON.stringify({ pid: deadPid(), acquiredAt, token: 'crashed' }));
      // ACT
      const lease = await slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(1, 2), owner);
      // ASSERT
      expect(lease.cpu).toBe(2);
    });

    it('never grants a ticket behind a waiting head, though the head process reads less idle cpu', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const scenario = {
        holder: { pool: slotPool(processSeeing(ports, 1), { capacity: 15, pushReserve: 2 }), cpu: 8 },
        head: slotPool(processSeeing(ports, 0.05), { capacity: 15, pushReserve: 2 }),
        behind: slotPool(processSeeing(ports, 0.5), { capacity: 15, pushReserve: 2 }),
        root,
      };
      // ACT
      const actual = await headNeverPassed(scenario);
      // ASSERT
      expect(actual.waitingWhenBehindGranted).toBe(0);
      expect(actual.headCpu).toBeGreaterThan(0);
    });

    it('never grants a ticket behind a waiting head, though the head process has a smaller capacity', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const scenario = {
        holder: { pool: slotPool(processSeeing(ports, 1), { capacity: 15, pushReserve: 2 }), cpu: 6 },
        head: slotPool(processSeeing(ports, 1), { capacity: 4, pushReserve: 2 }),
        behind: slotPool(processSeeing(ports, 1), { capacity: 15, pushReserve: 2 }),
        root,
      };
      // ACT
      const actual = await headNeverPassed(scenario);
      // ASSERT
      expect(actual.waitingWhenBehindGranted).toBe(0);
      expect(actual.headCpu).toBeGreaterThan(0);
    });

    it('re-queues a lease another process reclaimed after a stall instead of writing it back over capacity', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const stalled = await slotPool(processAhead(ports, 0, 100), { capacity: 4, pushReserve: 2 }).acquire(
        cpu(1, 4),
        owner,
      );
      const successor = await slotPool(processAhead(ports, 61_000, 5_000), { capacity: 4, pushReserve: 2 }).acquire(
        cpu(1, 4),
        owner,
      );
      // ACT
      await pause(400);
      const whileBothRun = {
        held: heldCpu(root),
        waiting: leaseStore(nodePorts().fs, root)
          .tickets()
          .map((ticket) => ticket.id),
      };
      successor.release();
      await pause(400);
      const afterSuccessor = leaseStore(nodePorts().fs, root)
        .leases()
        .map((record) => record.id);
      stalled.release();
      // ASSERT
      expect([stalled.cpu, successor.cpu]).toEqual([4, 4]);
      expect(whileBothRun).toEqual({ held: 4, waiting: [stalled.id] });
      expect(afterSuccessor).toEqual([stalled.id]);
      expect(heldCpu(root)).toBe(0);
    });

    it('keeps a heartbeat out while another process holds the admission mutex', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const lease = await slotPool(processAhead(ports, 0, 100), { capacity: 4, pushReserve: 2 }).acquire(
        cpu(1, 4),
        owner,
      );
      await pause(250);
      const letGo = holdMutex(ports, root);
      const before = leaseOf(root, lease.id)?.heartbeatAt;
      // ACT
      await pause(500);
      const whileHeld = leaseOf(root, lease.id)?.heartbeatAt;
      letGo();
      await pause(300);
      const afterwards = leaseOf(root, lease.id)?.heartbeatAt ?? 0;
      lease.release();
      // ASSERT
      expect(whileHeld).toBe(before);
      expect(afterwards).toBeGreaterThan(before ?? Infinity);
    });

    it('re-queues a reclaimed lease with its first arrival, so it is served before a ticket filed after it first arrived', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const stalled = await slotPool(processAhead(ports, 0, 100), { capacity: 4, pushReserve: 2 }).acquire(
        cpu(1, 4),
        owner,
      );
      await pause(50);
      const giveUp = new AbortController();
      const later = slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(1, 4), owner, giveUp.signal);
      later.catch(() => undefined);
      await filed(root, 1);
      const blocker = 'blocker' as LeaseId;
      const letGo = holdMutex(ports, root);
      leaseStore(ports.fs, root).removeLease(stalled.id);
      grantAsAnotherProcess(root, blocker, 4);
      letGo();
      await until(() => ticketIds(root).includes(stalled.id));
      // ACT
      leaseStore(ports.fs, root).removeLease(blocker);
      await until(() => leaseIds(root).length > 0);
      const granted = leaseIds(root);
      giveUp.abort();
      (await later.catch(() => undefined))?.release();
      stalled.release();
      // ASSERT
      expect(granted).toEqual([stalled.id]);
    });

    it('removes the re-queued ticket when a holder whose lease was reclaimed releases', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const { stalled, successor } = await reclaimedWhileRunning(ports, root);
      // ACT
      stalled.release();
      await pause(300);
      const left = ticketIds(root);
      successor.release();
      // ASSERT
      expect(left).toEqual([]);
    });

    it('lets a re-queued holder release only once a decider holding the mutex is done, so no lease is left for it', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const { stalled, successor } = await reclaimedWhileRunning(ports, root);
      const letGo = holdMutex(ports, root);
      successor.release();
      const [queued] = leaseStore(ports.fs, root).tickets();
      // ACT
      stalled.release();
      grantAsAnotherProcess(root, queued.id, 4);
      letGo();
      await pause(300);
      // ASSERT
      expect(queued.id).toBe(stalled.id);
      expect([leaseIds(root), ticketIds(root)]).toEqual([[], []]);
    });

    it('re-grants a reclaimed push at its first minimum and keeps heartbeating what it was granted, never what it held', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const requests = { stalled: cpu(2, 4, 'push'), successor: cpu(1, 2) };
      const { stalled, successor } = await reclaimedWhileRunning(ports, root, requests);
      // ACT
      await pause(600);
      const actual = { regranted: leaseOf(root, stalled.id)?.holding, held: heldCpu(root) };
      successor.release();
      stalled.release();
      // ASSERT
      expect([stalled.cpu, successor.cpu]).toEqual([4, 2]);
      expect(actual).toEqual({ regranted: { kind: 'cpu', cpu: 2 }, held: 4 });
    });

    it('keeps a waiter queued past the stale window by refreshing its ticket while it waits', async () => {
      // ARRANGE
      const { ports } = diskPorts();
      const waitedMilliseconds = 30_000;
      const observerAheadMilliseconds = 65_000;
      const holder = await slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(4, 4), owner);
      const clock = jumpingClock(ports);
      const waiting = pausing(clock.ports);
      const giveUp = new AbortController();
      const filedAndWaiting = waiting.nextPause();
      const outcome = slotPool(waiting.ports, { capacity: 4, pushReserve: 2 })
        .acquire(cpu(1, 4), owner, giveUp.signal)
        .catch(() => undefined);
      await filedAndWaiting;
      const triedAgain = waiting.nextPause();
      clock.jump(waitedMilliseconds);
      await triedAgain;
      // ACT
      const seen = slotPool(processAhead(ports, observerAheadMilliseconds, 5_000), {
        capacity: 4,
        pushReserve: 2,
      }).snapshot();
      giveUp.abort();
      holder.release();
      await outcome;
      // ASSERT
      expect(seen.waiting).toEqual([{ owner, request: cpu(1, 4) }]);
    });

    it('removes a lease another process granted to a ticket whose owner then gave up', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const holder = await slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(4, 4), owner);
      const waiting = pausing(ports);
      const giveUp = new AbortController();
      const paused = waiting.nextPause();
      const outcome = slotPool(waiting.ports, { capacity: 4, pushReserve: 2 })
        .acquire(cpu(1, 4), owner, giveUp.signal)
        .then(
          () => 'granted',
          () => 'gave up',
        );
      await paused;
      const [queued] = leaseStore(ports.fs, root).tickets();
      holder.release();
      grantAsAnotherProcess(root, queued.id, 4);
      // ACT
      giveUp.abort();
      const actual = await outcome;
      // ASSERT
      expect(actual).toBe('gave up');
      expect(leaseIds(root)).toEqual([]);
    });

    it('sweeps what a crash left behind once it is old, and keeps what a live process may still use', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const leftovers = ['mutex/3', 'mutex/staging.1-1-1', 'leases/a.json.1.ab.tmp', 'tickets/b.json.1.cd.tmp'];
      const fresh = ['mutex/staging.2-2-1', 'leases/c.json.2.ef.tmp'];
      mkdirSync(join(root, 'mutex'), { recursive: true });
      mkdirSync(join(root, 'leases'), { recursive: true });
      mkdirSync(join(root, 'tickets'), { recursive: true });
      for (const name of [...leftovers, ...fresh]) {
        if (name.endsWith('.tmp')) writeFileSync(join(root, name), '{');
        else mkdirSync(join(root, name));
      }
      const crashedOwner = { pid: deadPid(), acquiredAt: ports.clock.now(), token: 'crashed' };
      writeFileSync(join(root, 'mutex/3/owner.json'), JSON.stringify(crashedOwner));
      const twoMinutesAgo = new Date(ports.clock.now() - 120_000);
      for (const name of leftovers) utimesSync(join(root, name), twoMinutesAgo, twoMinutesAgo);
      // ACT
      const lease = await slotPool(ports, { capacity: 4, pushReserve: 2 }).acquire(cpu(1, 2), owner);
      lease.release();
      // ASSERT
      expect(leftovers.filter((name) => existsSync(join(root, name)))).toEqual([]);
      expect(fresh.filter((name) => existsSync(join(root, name)))).toEqual(fresh);
    });

    it('leaves no lease or ticket behind and the mutex free once every lease is released', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const pool = slotPool(ports, { capacity: 4, pushReserve: 2 });
      // ACT
      const lease = await pool.acquire(cpu(1, 2), owner);
      lease.release();
      // ASSERT
      const store = leaseStore(ports.fs, root);
      expect([store.leases(), store.tickets()]).toEqual([[], []]);
      expect(heldGenerations(root)).toEqual([]);
    });
  });
});
