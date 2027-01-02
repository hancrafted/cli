import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { CONFIG_FILE } from '@hancrafted/config';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Ports, ProcessResult } from '@hancrafted/kernel';
import { slotPool } from '@hancrafted/slots';
import { afterEach, describe, expect, inject, it } from 'vitest';

const CAPACITY = 6;
const REPOSITORIES = 3;
const PROCESSES = 6;
const STEPS_PER_RUN = 3;
const STEP_SECONDS = '0.5';
const SAMPLE_MILLISECONDS = 20;
const ENTRY = join(process.cwd(), 'src', 'main.ts');
const SYSTEM_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
const FIXED_IDLE_PRELOAD = [
  "import os from 'node:os';",
  "import { syncBuiltinESMExports } from 'node:module';",
  'const real = os.cpus();',
  'let reads = 0;',
  'os.cpus = () => {',
  '  reads += 1;',
  '  return real.map((cpu) => ({ ...cpu, times: { user: 0, nice: 0, sys: 0, irq: 0, idle: reads * 1000 } }));',
  '};',
  'syncBuiltinESMExports();',
].join('\n');
const cleanups: (() => void)[] = [];
const scaled = (milliseconds: number): number => Math.round(milliseconds * inject('timeoutScale'));

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function temporaryDirectory(prefix: string): AbsolutePath {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), prefix))) as AbsolutePath;
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

let fixedIdlePreload: string | undefined;

function entryArguments(): string[] {
  if (fixedIdlePreload === undefined) {
    const file = join(temporaryDirectory('pool-capacity-idle-'), 'fixed-idle.mjs');
    writeFileSync(file, FIXED_IDLE_PRELOAD);
    fixedIdlePreload = pathToFileURL(file).href;
    cleanups.push(() => {
      fixedIdlePreload = undefined;
    });
  }
  return ['--import', fixedIdlePreload, ENTRY, 'verify', 'unit'];
}

const inUnit = (command: string, args: readonly string[]) => ({
  command,
  args,
  lane: 'code',
  runsIn: [{ plan: 'unit', phase: 1 }],
});

function makeRepository(seconds: string, steps: number): AbsolutePath {
  const root = temporaryDirectory('pool-capacity-repo-');
  mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
  const tool = join(root, 'node_modules', '.bin', 'sleeper');
  writeFileSync(tool, '#!/bin/sh\nexec sleep "$1"\n');
  chmodSync(tool, 0o755);
  writeFileSync(join(root, 'package.json'), '{}');
  const own = Array.from({ length: steps }, (_, index) => [`work-${index + 1}`, inUnit('sleeper', [seconds])]);
  writeFileSync(join(root, CONFIG_FILE), JSON.stringify({ verify: { steps: Object.fromEntries(own) } }));
  return root;
}

function machineOn(stateDirectory: AbsolutePath): Ports {
  const real = nodePorts();
  return { ...real, machine: { ...real.machine, stateDirectory } };
}

function environmentFor(ports: Ports, capacity: number, extra: Record<string, string> = {}) {
  return ports.machine.baseEnvironment({
    HANCRAFTED_STATE_DIRECTORY: ports.machine.stateDirectory,
    HANCRAFTED_SLOTS: 'on',
    HANCRAFTED_CPU_SLOTS: String(capacity),
    HANCRAFTED_LEASE: '',
    PATH: SYSTEM_PATH,
    ...extra,
  });
}

function verifyUnit(ports: Ports, cwd: AbsolutePath, capacity: number): Promise<ProcessResult> {
  const environment = environmentFor(ports, capacity);
  return ports.proc.run({
    command: process.execPath,
    args: entryArguments(),
    cwd,
    environment,
    output: 'capture',
  });
}

const pause = (milliseconds: number) => new Promise<void>((done) => setTimeout(done, milliseconds));

interface Peaks {
  cpu: number;
  holders: number;
  waiting: number;
}

async function sampleWhile(work: Promise<unknown>, ports: Ports): Promise<Peaks> {
  const pool = slotPool(ports, { capacity: CAPACITY, pushReserve: 2 });
  const peaks: Peaks = { cpu: 0, holders: 0, waiting: 0 };
  let finished = false;
  void work.finally(() => {
    finished = true;
  });
  while (!finished) {
    const { holders, waiting } = pool.snapshot();
    peaks.cpu = Math.max(
      peaks.cpu,
      holders.reduce((total, holder) => total + holder.cpu, 0),
    );
    peaks.holders = Math.max(peaks.holders, holders.length);
    peaks.waiting = Math.max(peaks.waiting, waiting.length);
    await pause(SAMPLE_MILLISECONDS);
  }
  return peaks;
}

describe('success cases', () => {
  describe('verify unit across repositories sharing one state directory', () => {
    it(
      'never holds more cpu at once than the capacity while six runs over three repositories all pass',
      async () => {
        // ARRANGE
        const ports = machineOn(temporaryDirectory('pool-capacity-state-'));
        const repositories = Array.from({ length: REPOSITORIES }, () => makeRepository(STEP_SECONDS, STEPS_PER_RUN));
        const runs = Array.from({ length: PROCESSES }, (_, index) =>
          verifyUnit(ports, repositories[index % REPOSITORIES], CAPACITY),
        );
        // ACT
        const [results, peaks] = await Promise.all([Promise.all(runs), sampleWhile(Promise.all(runs), ports)]);
        // ASSERT
        expect(results.map((result) => result.code)).toEqual(Array(PROCESSES).fill(0));
        expect(peaks.cpu).toBeLessThanOrEqual(CAPACITY);
        expect(peaks.cpu).toBeGreaterThan(0);
        expect(peaks.holders).toBeGreaterThanOrEqual(2);
        expect(peaks.waiting).toBeGreaterThanOrEqual(1);
      },
      scaled(120_000),
    );
  });
});

describe('failure cases', () => {
  describe('verify unit after a holder was killed', () => {
    it(
      'reclaims the lease of a killed run so a waiting run finishes',
      async () => {
        // ARRANGE
        const ports = machineOn(temporaryDirectory('pool-capacity-state-'));
        const long = makeRepository('20', 1);
        const short = makeRepository('0.2', 1);
        const holder = spawn(process.execPath, entryArguments(), {
          cwd: long,
          env: environmentFor(ports, 1),
          detached: true,
          stdio: 'ignore',
        });
        cleanups.push(() => holder.pid !== undefined && killGroup(holder.pid));
        const pool = slotPool(ports, { capacity: 1, pushReserve: 2 });
        while (pool.snapshot().holders.length === 0) await pause(SAMPLE_MILLISECONDS);
        const waiter = verifyUnit(ports, short, 1);
        await pause(500);
        // ACT
        killGroup(holder.pid as number);
        const result = await waiter;
        // ASSERT
        expect(result.code).toBe(0);
      },
      scaled(60_000),
    );
  });
});

function killGroup(pid: number): void {
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    return;
  }
}

describe('edge cases', () => {
  describe('verify unit nested in a step', () => {
    it(
      'finishes although its parent holds the whole pool, since a nested run never touches the pool',
      async () => {
        // ARRANGE
        const ports = machineOn(temporaryDirectory('pool-capacity-state-'));
        const inner = makeRepository('0.2', 2);
        const outer = makeRepository('0.1', 0);
        const innerRun = `${process.execPath} ${ENTRY} verify unit`;
        writeFileSync(
          join(outer, CONFIG_FILE),
          JSON.stringify({ verify: { steps: { inner: inUnit('sh', ['-c', `cd ${inner} && ${innerRun}`]) } } }),
        );
        // ACT
        const result = await verifyUnit(ports, outer, 2);
        // ASSERT
        expect(result.code).toBe(0);
        expect(result.stdout).toContain('✔ inner');
      },
      scaled(30_000),
    );
  });
});
