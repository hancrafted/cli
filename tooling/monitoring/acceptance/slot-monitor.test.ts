import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, LeaseOwner, SlotRequest } from '@hancrafted/kernel';
import { slotPool } from '@hancrafted/slots';
import { afterEach, describe, expect, it } from 'vitest';
import { createSlotMonitor, servePage } from '../src/slot-monitor.ts';

const ROOT = '/work/cli' as AbsolutePath;
const LIMITS = { capacity: 12, pushReserve: 2 };
const STATUS = 'slot pool: 0 of 12 cpu slots held, 2 kept free for pushes\nholding: nothing\n';
const IDLE = Array.from({ length: 16 }, () => ({ idle: 100, busy: 0 }));
const THREE_QUARTERS_BUSY = Array.from({ length: 16 }, () => ({ idle: 125, busy: 75 }));

const opened: (() => void)[] = [];
afterEach(() => opened.splice(0).forEach((close) => close()));

const ownerOf = (checkout: string, label: string): LeaseOwner => ({
  repo: '/work/cli/.git' as AbsolutePath,
  worktree: `/work/cli/.worktrees/${checkout}` as AbsolutePath,
  label,
});

const cpu = (minimum: number, maximum: number): SlotRequest => ({ kind: 'cpu', minimum, maximum });

function machineWith(seed: MemorySeed = {}) {
  const respond: MemorySeed['respond'] = ({ command }) => ({
    code: 0,
    stdout: command === 'ps' ? '' : STATUS,
    stderr: '',
    milliseconds: 0,
  });
  return memoryPorts({ cores: 16, respond, ...seed });
}

function temporaryFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'slot-monitor-'));
  opened.push(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

describe('success cases', () => {
  it('shows a lease that the real pool granted, with its checkout, step and slots', async () => {
    // ARRANGE
    const ports = machineWith();
    await slotPool(ports, LIMITS).acquire(cpu(3, 4), ownerOf('alpha', 'verify:quick:test'));
    const monitor = createSlotMonitor(ports, ROOT);
    // ACT
    const { holders, size } = await monitor.sample();
    // ASSERT
    expect(size).toEqual(LIMITS);
    expect(holders).toEqual([expect.objectContaining({ checkout: 'alpha', step: 'verify:quick:test', slots: 4 })]);
  });

  it('shows a ticket that the real pool keeps waiting', async () => {
    // ARRANGE
    const ports = machineWith();
    const pool = slotPool({ ...ports, clock: { ...ports.clock, sleep: () => new Promise(() => {}) } }, LIMITS);
    const waiting = { ...ports, machine: { ...ports.machine, cpuTimes: () => IDLE } };
    void pool.acquire(cpu(1, 12), ownerOf('alpha', 'verify:quick:test'));
    const monitor = createSlotMonitor(waiting, ROOT);
    // ACT
    const { waiters } = await monitor.sample();
    // ASSERT
    expect(waiters).toEqual([expect.objectContaining({ checkout: 'alpha', minimum: 1, maximum: 12 })]);
  });

  it('serves a page and a view that names the holder', async () => {
    // ARRANGE
    const ports = machineWith();
    await slotPool(ports, LIMITS).acquire(cpu(3, 4), ownerOf('alpha', 'verify:quick:test'));
    const state = await createSlotMonitor(ports, ROOT).sample();
    const server = await servePage({ port: 0, page: '<title>Slot pool</title>', latest: () => state });
    opened.push(server.close);
    // ACT
    const page = await (await fetch(server.url)).text();
    const view = await (await fetch(`${server.url}view`)).text();
    // ASSERT
    expect(page).toContain('Slot pool');
    expect(view).toContain('alpha');
  });

  it('reads the size of the pool from the real slot command', async () => {
    // ARRANGE
    const stateDirectory = temporaryFolder() as AbsolutePath;
    const real = nodePorts();
    const extra = { HANCRAFTED_SLOTS: 'on', HANCRAFTED_CPU_SLOTS: '12', HANCRAFTED_STATE_DIRECTORY: stateDirectory };
    const inherited = (name: string): boolean => name.startsWith('HANCRAFTED_') && !(name in extra);
    const baseEnvironment = () => real.machine.baseEnvironment(extra, inherited);
    const machine = { ...real.machine, stateDirectory, baseEnvironment };
    // ACT
    const { size } = await createSlotMonitor({ ...real, machine }, sourceTreeRoot()).sample();
    // ASSERT
    expect(size).toEqual(LIMITS);
  });
});

describe('failure cases', () => {
  it('leaves out a lease whose process is dead, as the pool does', async () => {
    // ARRANGE
    const ports = machineWith({ isAlive: () => false });
    await slotPool(ports, LIMITS).acquire(cpu(1, 1), ownerOf('alpha', 'verify:quick:lint'));
    // ACT
    const { holders } = await createSlotMonitor(ports, ROOT).sample();
    // ASSERT
    expect(holders).toEqual([]);
  });

  it('refuses a request that names another host', async () => {
    // ARRANGE
    const state = await createSlotMonitor(machineWith(), ROOT).sample();
    const server = await servePage({ port: 0, page: '', latest: () => state });
    opened.push(server.close);
    const { request } = await import('node:http');
    const forbidden = 403;
    // ACT
    const status = await new Promise((resolve) => {
      request(`${server.url}view`, { headers: { host: 'example.com' } }, (response) => {
        response.resume();
        resolve(response.statusCode);
      }).end();
    });
    // ASSERT
    expect(status).toBe(forbidden);
  });
});

describe('edge cases', () => {
  it('has no size when the pool is off, and keeps running', async () => {
    // ARRANGE
    const stdout = 'slot pool: off, every request gets its maximum at once\n';
    const ports = machineWith({ respond: () => ({ code: 0, stdout, stderr: '', milliseconds: 0 }) });
    // ACT
    const { size, holders } = await createSlotMonitor(ports, ROOT).sample();
    // ASSERT
    expect(size).toBeUndefined();
    expect(holders).toEqual([]);
  });

  it('keeps one entry of history for each sample and measures the busy cores between two', async () => {
    // ARRANGE
    const monitor = createSlotMonitor(machineWith({ cpuTimes: [IDLE, IDLE, THREE_QUARTERS_BUSY] }), ROOT);
    const busyCores = [0, 12];
    // ACT
    await monitor.sample();
    const { history } = await monitor.sample();
    // ASSERT
    expect(history.map((sample) => sample.busyCores)).toEqual(busyCores);
  });
});
