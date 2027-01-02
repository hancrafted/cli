import { spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CONFIG_FILE } from '@hancrafted/config';
import { afterEach, describe, expect, inject, it } from 'vitest';

const ENTRY = join(process.cwd(), 'src', 'main.ts');
const SYSTEM_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
const POLL_MILLISECONDS = 50;
const WRITER = [
  '#!/bin/sh',
  'echo "start" >> "$1"',
  'tries=0',
  'while [ ! -e "$2" ] && [ "$tries" -lt 1200 ]; do sleep 0.1; tries=$((tries + 1)); done',
  'mkdir -p dist',
  'echo "$$" > dist/app',
  'echo "end" >> "$1"',
  'exit "$3"',
].join('\n');
const cleanups: (() => void)[] = [];
const scaled = (milliseconds: number): number => Math.round(milliseconds * inject('timeoutScale'));

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function temporaryDirectory(prefix: string): string {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

interface Repository {
  root: string;
  log: string;
  state: string;
  go: () => void;
}

function makeRepository(exitCodes: readonly string[]): Repository {
  const root = temporaryDirectory('build-lock-repo-');
  const log = join(root, 'steps.log');
  const sentinel = join(root, 'go');
  const go = () => writeFileSync(sentinel, '');
  mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
  const writer = join(root, 'node_modules', '.bin', 'writer');
  writeFileSync(writer, WRITER);
  chmodSync(writer, 0o755);
  writeFileSync(join(root, 'package.json'), '{}');
  const steps = exitCodes.map((code, index) => [
    `bin-${index + 1}`,
    {
      command: 'writer',
      args: [log, sentinel, code],
      lane: 'code',
      runsIn: [{ plan: index === 0 ? 'unit' : 'nightly', phase: 1 }],
      outputFiles: ['dist/app'],
    },
  ]);
  writeFileSync(join(root, CONFIG_FILE), JSON.stringify({ verify: { steps: Object.fromEntries(steps) } }));
  cleanups.push(() => {
    if (existsSync(root)) go();
  });
  return { root, log, state: temporaryDirectory('build-lock-state-'), go };
}

interface Running {
  pid: number;
  output: () => string;
  exited: Promise<number | null>;
  kill: () => void;
}

function startVerify({ root, state }: Repository, plan: string, extra: readonly string[] = []): Running {
  const environment = {
    PATH: SYSTEM_PATH,
    HANCRAFTED_STATE_DIRECTORY: state,
    HANCRAFTED_LEASE: '',
    HOME: state,
    HANCRAFTED_SLOTS: 'off',
  };
  const child = spawn(process.execPath, [ENTRY, 'verify', plan, ...extra], { cwd: root, env: environment });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  const exited = new Promise<number | null>((done) => child.on('close', (code) => done(code)));
  cleanups.push(() => child.kill('SIGKILL'));
  return { pid: child.pid ?? 0, output: () => output, exited, kill: () => child.kill('SIGKILL') };
}

const pause = (milliseconds: number) => new Promise<void>((done) => setTimeout(done, milliseconds));

async function until(condition: () => boolean, what: string): Promise<void> {
  const tries = Math.ceil(scaled(30_000) / POLL_MILLISECONDS);
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (condition()) return;
    await pause(POLL_MILLISECONDS);
  }
  throw new Error(`timed out waiting for ${what}`);
}

const logLines = ({ log }: Repository): string[] =>
  existsSync(log)
    ? readFileSync(log, 'utf8')
        .split('\n')
        .filter((line) => line !== '')
    : [];

const waitingFor = (pid: number) => `waiting for pid ${pid} (verify:unit bin-1) to finish writing build outputs in`;

describe('success cases', () => {
  describe('two verify runs in one checkout', () => {
    it('makes the second run wait for the build step of the first, then both pass', async () => {
      // ARRANGE
      const repository = makeRepository(['0']);
      const serial = ['start', 'end', 'start', 'end'];
      const first = startVerify(repository, 'unit');
      await until(() => logLines(repository).includes('start'), 'the first build step to start');
      // ACT
      const second = startVerify(repository, 'unit');
      await until(() => second.output().includes(waitingFor(first.pid)), 'the second run to wait');
      repository.go();
      const codes = await Promise.all([first.exited, second.exited]);
      // ASSERT
      expect(codes).toEqual([0, 0]);
      expect(logLines(repository)).toEqual(serial);
      expect(second.output()).toContain(waitingFor(first.pid));
      expect(first.output()).not.toContain('waiting for pid');
    });
  });
});

describe('failure cases', () => {
  describe('two verify runs in one checkout', () => {
    it('lets the second run in when the build step of the first fails', async () => {
      // ARRANGE
      const repository = makeRepository(['3', '0']);
      const first = startVerify(repository, 'unit');
      await until(() => logLines(repository).includes('start'), 'the first build step to start');
      // ACT
      const second = startVerify(repository, 'nightly');
      await until(() => second.output().includes(waitingFor(first.pid)), 'the second run to wait');
      repository.go();
      const codes = await Promise.all([first.exited, second.exited]);
      // ASSERT
      expect(codes).toEqual([1, 0]);
      expect(second.output()).toContain(waitingFor(first.pid));
      expect(second.output()).toContain('✔ verify:nightly: PASS');
    });
  });
});

describe('edge cases', () => {
  describe('two verify runs in one checkout', () => {
    it('takes the build lock over when the run holding it is killed with SIGKILL', async () => {
      // ARRANGE
      const repository = makeRepository(['0']);
      const first = startVerify(repository, 'unit');
      await until(() => logLines(repository).includes('start'), 'the first build step to start');
      const second = startVerify(repository, 'unit');
      await until(() => second.output().includes(waitingFor(first.pid)), 'the second run to wait');
      // ACT
      first.kill();
      repository.go();
      const code = await second.exited;
      // ASSERT
      expect(await first.exited).toBeNull();
      expect(code).toBe(0);
      expect(second.output()).toContain(`pid ${first.pid} (verify:unit bin-1) held the build lock of`);
      expect(second.output()).toContain('✔ verify:unit: PASS');
    });

    it('prints a dry run at once while another run holds the build lock', async () => {
      // ARRANGE
      const repository = makeRepository(['0']);
      const first = startVerify(repository, 'unit');
      await until(() => logLines(repository).includes('start'), 'the first build step to start');
      // ACT
      const dry = startVerify(repository, 'unit', ['--dry-run']);
      const code = await dry.exited;
      const linesWhileHeld = logLines(repository);
      repository.go();
      // ASSERT
      expect(code).toBe(0);
      expect(linesWhileHeld).toEqual(['start']);
      expect(dry.output()).not.toContain('waiting for pid');
      expect(await first.exited).toBe(0);
    });

    it('runs without the build lock and says so when the state folder cannot be written', async () => {
      // ARRANGE
      const repository = makeRepository(['0']);
      repository.go();
      chmodSync(repository.state, 0o500);
      cleanups.unshift(() => chmodSync(repository.state, 0o700));
      // ACT
      const run = startVerify(repository, 'unit');
      const code = await run.exited;
      // ASSERT
      expect(code).toBe(0);
      expect(run.output()).toContain('⚠ verify:unit: build lock unavailable (EACCES); running without it');
      expect(logLines(repository)).toEqual(['start', 'end']);
    });
  });
});
