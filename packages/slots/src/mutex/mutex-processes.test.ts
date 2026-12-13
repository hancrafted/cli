import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const WORKER_DEADLINE_MILLISECONDS = 4_000;
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const WORKER = `
import { appendFileSync, existsSync, mkdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [mutexModule, hostModule, root, out, indexText, entriesText, holdText] = process.argv.slice(2);
const { withMutex } = await import(mutexModule);
const { nodePorts } = await import(hostModule);
const pause = (milliseconds) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
let seed = Number(indexText) * 7919 + 17;
const jitter = (longest) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  pause(seed % longest);
};
const real = nodePorts();
const delayed = (name, longest) => (...args) => {
  jitter(longest);
  const answer = real.fs[name](...args);
  jitter(4);
  return answer;
};
const fs = { ...real.fs };
for (const name of ['read', 'list', 'kindOf', 'modifiedAt', 'write', 'makeDirectory', 'remove']) fs[name] = delayed(name, 4);
fs.rename = delayed('rename', 40);
const ports = { ...real, fs };
writeFileSync(join(out, 'ready-' + indexText), '');
while (!existsSync(join(out, 'go'))) pause(1);
for (let entry = 0; entry < Number(entriesText); entry += 1) {
  await withMutex(ports, root, () => {
    try {
      mkdirSync(join(out, 'inside'));
    } catch {
      appendFileSync(join(out, 'overlaps'), process.pid + '\\n');
      return;
    }
    appendFileSync(join(out, 'entries'), process.pid + '\\n');
    pause(Number(holdText));
    rmdirSync(join(out, 'inside'));
  });
}
process.exit(0);
`;

interface Race {
  readonly root: string;
  readonly out: string;
}

function race(): Race {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'slots-mutex-')));
  cleanups.push(() => rmSync(state, { recursive: true, force: true }));
  const out = join(state, 'out');
  mkdirSync(out);
  writeFileSync(join(out, 'worker.mjs'), WORKER);
  return { root: join(state, 'slots'), out };
}

function start(
  scene: Race,
  run: { readonly processes: number; readonly entries: number; readonly holdMilliseconds: number },
) {
  const modules = [
    join(import.meta.dirname, 'mutex.impure.ts'),
    join(import.meta.dirname, '../../../host/src/index.ts'),
  ];
  return Array.from({ length: run.processes }, (_, index) => {
    const args = [...modules, scene.root, scene.out, String(index), String(run.entries), String(run.holdMilliseconds)];
    const child = spawn(process.execPath, [join(scene.out, 'worker.mjs'), ...args], {
      stdio: ['ignore', 'ignore', 'inherit'],
      timeout: WORKER_DEADLINE_MILLISECONDS,
    });
    cleanups.unshift(() => child.kill('SIGKILL'));
    return child;
  });
}

const exited = (child: ChildProcess) => new Promise<number | null>((done) => child.on('exit', (code) => done(code)));

const lines = (path: string): string[] => (existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : []);

async function outcome(scene: Race, children: readonly ChildProcess[]) {
  const codes = await Promise.all(children.map(exited));
  return { codes, entries: lines(join(scene.out, 'entries')).length, overlaps: lines(join(scene.out, 'overlaps')) };
}

function deadPid(): number {
  return spawnSync(process.execPath, ['-e', '']).pid;
}

function crashed(scene: Race): void {
  const owner = (token: string) => JSON.stringify({ pid: deadPid(), acquiredAt: 1, token });
  for (const [folder, token] of [
    ['mutex', 'crashed-holder'],
    ['break', 'crashed-breaker'],
    ['mutex/7', 'crashed-holder'],
  ] as const) {
    mkdirSync(join(scene.root, folder), { recursive: true });
    writeFileSync(join(scene.root, folder, 'owner.json'), owner(token));
  }
}

async function go(scene: Race, processes: number): Promise<void> {
  const ready = () =>
    Array.from({ length: processes }, (_, index) => join(scene.out, `ready-${index}`)).every(existsSync);
  while (!ready()) await new Promise((done) => setTimeout(done, 2));
  writeFileSync(join(scene.out, 'go'), '');
}

async function untilEntered(scene: Race): Promise<void> {
  while (lines(join(scene.out, 'entries')).length === 0) await new Promise((done) => setTimeout(done, 2));
}

const cleanRun = (processes: number, entries: number) => ({
  codes: Array.from({ length: processes }, () => 0),
  entries,
  overlaps: [],
});

describe('success cases', () => {
  describe('withMutex across processes', () => {
    it('lets eight processes over one directory in one at a time', async () => {
      // ARRANGE
      const scene = race();
      const children = start(scene, { processes: 8, entries: 4, holdMilliseconds: 1 });
      const expected = cleanRun(8, 32);
      // ACT
      await go(scene, children.length);
      const actual = await outcome(scene, children);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('withMutex across processes', () => {
    it('lets one process in at a time when every waiter judges a crashed breaker and a crashed holder stale at once', async () => {
      // ARRANGE
      const scene = race();
      crashed(scene);
      const children = start(scene, { processes: 12, entries: 1, holdMilliseconds: 60 });
      const expected = cleanRun(12, 12);
      // ACT
      await go(scene, children.length);
      const actual = await outcome(scene, children);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('withMutex across processes', () => {
    it('lets the others in at once when a holder is killed inside the mutex, one at a time', async () => {
      // ARRANGE
      const scene = race();
      const [victim] = start(scene, { processes: 1, entries: 1, holdMilliseconds: 60_000 });
      await go(scene, 1);
      await untilEntered(scene);
      const expected = cleanRun(6, 1 + 6 * 3);
      // ACT
      victim.kill('SIGKILL');
      await exited(victim);
      rmSync(join(scene.out, 'inside'), { recursive: true });
      const actual = await outcome(scene, start(scene, { processes: 6, entries: 3, holdMilliseconds: 1 }));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
