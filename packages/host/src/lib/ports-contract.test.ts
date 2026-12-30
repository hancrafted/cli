import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryPorts } from './memory-ports.impure.ts';
import { nodeClock } from './node-clock.impure.ts';
import { nodeFs } from './node-fs.impure.ts';
import { treeAssets } from './node-assets.impure.ts';
import { nodeHash } from './node-hash.impure.ts';
import { nodeMachine } from './node-machine.impure.ts';
import { createNodeProc } from './node-proc.impure.ts';

interface Fixture {
  ports: Ports;
  root: AbsolutePath;
  deadPid: number;
}

const MEMORY_DEAD_PID = 424_242;

const VARIABLES = {
  GIT_DIR: '/elsewhere/.git',
  GIT_INDEX_FILE: '/elsewhere/index',
  HOME: '/home/user',
  EMPTY: undefined,
};
const EXPECTED_RUN = { code: 3, stdout: 'out', stderr: 'err' };
const NODE_SCRIPT = "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)";
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function nodeFixture(): Fixture {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ports-contract-'))) as AbsolutePath;
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'dir'));
  mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
  writeFileSync(join(root, 'a.txt'), 'hello');
  writeFileSync(join(root, 'dir', 'b.txt'), 'b');
  symlinkSync(join(root, 'a.txt'), join(root, 'link'));
  writeFileSync(join(root, 'node_modules', '.bin', 'tool'), '#!/bin/sh\n');
  chmodSync(join(root, 'node_modules', '.bin', 'tool'), 0o755);
  const machine = nodeMachine(VARIABLES);
  const assets = treeAssets(root);
  const ports = {
    fs: nodeFs,
    proc: createNodeProc(process.platform),
    clock: nodeClock,
    machine,
    assets,
    hash: nodeHash,
  } satisfies Ports;
  const deadPid = spawnSync(process.execPath, ['-e', '']).pid;
  return { ports: { ...ports, proc: scenarioProc(ports.proc) }, root, deadPid };
}

function scenarioProc(real: Ports['proc']): Ports['proc'] {
  return { ...real, run: (request) => real.run({ ...request, command: process.execPath, args: ['-e', NODE_SCRIPT] }) };
}

function memoryFixture(): Fixture {
  const respond = () => ({ ...EXPECTED_RUN, milliseconds: 0 });
  const ports = memoryPorts({
    files: { '/repo/a.txt': 'hello', '/repo/dir/b.txt': 'b', '/repo/node_modules/.bin/tool': '#!/bin/sh\n' },
    symlinks: { '/repo/link': '/repo/a.txt' },
    variables: VARIABLES,
    respond,
  });
  return { ports, root: '/repo' as AbsolutePath, deadPid: MEMORY_DEAD_PID };
}

const adapters: [string, () => Fixture][] = [
  ['node', nodeFixture],
  ['memory', memoryFixture],
];

const at = (fixture: Fixture, name: string): AbsolutePath => `${fixture.root}/${name}` as AbsolutePath;

describe('success cases', () => {
  describe.each(adapters)('%s fs', (_name, make) => {
    it('reads text, following a symlink', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = [fixture.ports.fs.read(at(fixture, 'a.txt')), fixture.ports.fs.read(at(fixture, 'link'))];
      // ASSERT
      expect(actual).toEqual([
        { kind: 'text', text: 'hello' },
        { kind: 'text', text: 'hello' },
      ]);
    });

    it('reads the bytes of a file, following a symlink', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = [
        fixture.ports.fs.readBytes(at(fixture, 'a.txt')),
        fixture.ports.fs.readBytes(at(fixture, 'link')),
      ];
      // ASSERT
      expect(actual).toEqual([new TextEncoder().encode('hello'), new TextEncoder().encode('hello')]);
    });

    it('lists a directory sorted by name with the kind of each entry, links not followed', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.fs.list(fixture.root);
      // ASSERT
      expect(actual).toEqual([
        { name: 'a.txt', kind: 'file' },
        { name: 'dir', kind: 'directory' },
        { name: 'link', kind: 'symlink' },
        { name: 'node_modules', kind: 'directory' },
      ]);
    });

    it('answers the kind of a path with and without following a link', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const actual = [
        fs.kindOf(at(fixture, 'link'), false),
        fs.kindOf(at(fixture, 'link'), true),
        fs.kindOf(at(fixture, 'dir'), true),
      ];
      // ASSERT
      expect(actual).toEqual(['symlink', 'file', 'directory']);
    });

    it('links a path to a target, and answers the real path behind a link', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      const target = fs.realPath(at(fixture, 'dir')) as AbsolutePath;
      // ACT
      fs.link(target, at(fixture, 'dir-link'));
      // ASSERT
      expect(fs.kindOf(at(fixture, 'dir-link'), false)).toBe('symlink');
      expect(fs.list(at(fixture, 'dir-link'))).toEqual([{ name: 'b.txt', kind: 'file' }]);
      expect(fs.realPath(at(fixture, 'dir-link'))).toBe(target);
      expect(fs.realPath(at(fixture, 'link'))).toBe(fs.realPath(at(fixture, 'a.txt')));
    });

    it('resolves a relative link target against the folder of the link', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      const relativeTarget = '../a.txt';
      // ACT
      fs.link(relativeTarget, at(fixture, 'dir/relative-link'));
      // ASSERT
      expect(fs.kindOf(at(fixture, 'dir/relative-link'), false)).toBe('symlink');
      expect(fs.read(at(fixture, 'dir/relative-link'))).toEqual({ kind: 'text', text: 'hello' });
      expect(fs.realPath(at(fixture, 'dir/relative-link'))).toBe(fs.realPath(at(fixture, 'a.txt')));
    });

    it('reads the target of a link as it was written, without resolving it', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      const target = '../missing/nowhere.md';
      fs.link(target, at(fixture, 'dir/dangling-link'));
      // ACT
      const actual = fs.readLink(at(fixture, 'dir/dangling-link'));
      // ASSERT
      expect(actual).toBe(target);
    });

    it('removes a link without touching what it points at', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      fs.link(fs.realPath(at(fixture, 'dir')) as AbsolutePath, at(fixture, 'dir-link'));
      // ACT
      fs.remove(at(fixture, 'dir-link'));
      // ASSERT
      expect(fs.kindOf(at(fixture, 'dir-link'), false)).toBeUndefined();
      expect(fs.read(at(fixture, 'dir/b.txt'))).toEqual({ kind: 'text', text: 'b' });
    });

    it('makes nested directories once, makes a temporary directory, and removes a tree', () => {
      // ARRANGE
      const { fs } = make().ports;
      // ACT
      const temporary = fs.makeTemporaryDirectory('contract-');
      const made = [
        fs.makeDirectory(`${temporary}/p/q` as AbsolutePath, false),
        fs.makeDirectory(`${temporary}/p/q` as AbsolutePath, false),
      ];
      fs.remove(temporary);
      // ASSERT
      expect(made).toEqual(['made', 'exists']);
      expect(fs.kindOf(temporary, true)).toBeUndefined();
    });
  });

  describe.each(adapters)('%s fs writes', (_name, make) => {
    it('writes a file, replaces it on a second write and leaves no staging file behind', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      const target = at(fixture, 'written.json');
      // ACT
      fs.write(target, 'first');
      fs.write(target, 'second');
      // ASSERT
      expect(fs.read(target)).toEqual({ kind: 'text', text: 'second' });
      expect(fs.list(fixture.root)?.map((entry) => entry.name)).not.toContainEqual(expect.stringMatching(/\.tmp$/));
    });

    it('moves a directory with what it holds to a path that holds nothing', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const moved = fs.rename(at(fixture, 'dir'), at(fixture, 'moved'));
      // ASSERT
      expect(moved).toBe('renamed');
      expect(fs.read(at(fixture, 'moved/b.txt'))).toEqual({ kind: 'text', text: 'b' });
      expect(fs.kindOf(at(fixture, 'dir'), false)).toBeUndefined();
    });

    it('answers a modification time near the clock for a file and for a directory just made', () => {
      // ARRANGE
      const fixture = make();
      const { fs, clock } = fixture.ports;
      const target = at(fixture, 'stamped.json');
      const folder = at(fixture, 'stamped');
      // ACT
      fs.write(target, 'x');
      fs.makeDirectory(folder, true);
      // ASSERT
      expect(Math.abs(clock.now() - (fs.modifiedAt(target) ?? 0))).toBeLessThan(5_000);
      expect(Math.abs(clock.now() - (fs.modifiedAt(folder) ?? 0))).toBeLessThan(5_000);
    });
  });

  describe.each(adapters)('%s proc', (_name, make) => {
    it('reports the pid of its own process as alive', () => {
      // ARRANGE
      const { proc } = make().ports;
      // ACT
      const actual = proc.isAlive(proc.pid);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('reads the same start time of its own process twice', () => {
      // ARRANGE
      const { proc } = make().ports;
      // ACT
      const first = proc.startTime(proc.pid);
      const second = proc.startTime(proc.pid);
      // ASSERT
      expect(first).toEqual(expect.any(String));
      expect(first).not.toBe('');
      expect(second).toBe(first);
    });

    it('finds a tool under node_modules/.bin', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.proc.which('tool', fixture.root);
      // ASSERT
      expect(actual).toBe(at(fixture, 'node_modules/.bin/tool'));
    });

    it('returns the exit code and both output streams of a command', async () => {
      // ARRANGE
      const fixture = make();
      const environment = fixture.ports.machine.baseEnvironment();
      // ACT
      const actual = await fixture.ports.proc.run({
        command: 'any',
        args: [],
        cwd: fixture.root,
        environment,
        output: 'capture',
      });
      // ASSERT
      expect(actual).toMatchObject(EXPECTED_RUN);
    });
  });

  describe.each(adapters)('%s clock', (_name, make) => {
    it('moves forward at least as far as it slept', async () => {
      // ARRANGE
      const { clock } = make().ports;
      const before = clock.now();
      // ACT
      await clock.sleep(20);
      // ASSERT
      expect(clock.now() - before).toBeGreaterThanOrEqual(20);
    });
  });

  describe.each(adapters)('%s clock repeat', (_name, make) => {
    it('runs the task each period while time passes, and stops once cancelled', async () => {
      // ARRANGE
      const { clock } = make().ports;
      let runs = 0;
      const stop = clock.repeat(5, () => {
        runs += 1;
      });
      // ACT
      await clock.sleep(100);
      stop();
      const stopped = runs;
      await clock.sleep(50);
      // ASSERT
      expect(stopped).toBeGreaterThanOrEqual(2);
      expect(runs).toBe(stopped);
    });
  });

  describe.each(adapters)('%s machine', (_name, make) => {
    it('reports an absolute state directory and an absolute data directory apart from it', () => {
      // ARRANGE
      const { machine } = make().ports;
      // ACT
      const actual = [machine.stateDirectory, machine.dataDirectory];
      // ASSERT
      expect(actual.map((directory) => isAbsolute(directory))).toEqual([true, true]);
      expect(new Set(actual).size).toBe(2);
    });

    it('hands a child the variables minus the git repository ones, then the extras', () => {
      // ARRANGE
      const { machine } = make().ports;
      // ACT
      const actual = machine.baseEnvironment({ PATH: '/bin' });
      // ASSERT
      expect(actual).toEqual({ HOME: '/home/user', PATH: '/bin' });
    });
  });
});

describe('failure cases', () => {
  describe.each(adapters)('%s fs', (_name, make) => {
    it('answers undefined for the bytes of an absent file or a directory instead of throwing', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = [fixture.ports.fs.readBytes(at(fixture, 'nope')), fixture.ports.fs.readBytes(at(fixture, 'dir'))];
      // ASSERT
      expect(actual).toEqual([undefined, undefined]);
    });

    it('answers missing for an absent file and failed for a directory instead of throwing', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = [fixture.ports.fs.read(at(fixture, 'nope')), fixture.ports.fs.read(at(fixture, 'dir'))];
      // ASSERT
      expect(actual[0]).toEqual({ kind: 'missing' });
      expect(actual[1]?.kind).toBe('failed');
    });

    it('answers undefined for the listing and kind of an absent path or a file', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const actual = [
        fs.list(at(fixture, 'nope')),
        fs.list(at(fixture, 'a.txt')),
        fs.kindOf(at(fixture, 'nope'), true),
      ];
      // ASSERT
      expect(actual).toEqual([undefined, undefined, undefined]);
    });

    it('refuses an exclusive directory whose parent is absent, and reports an existing one', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const refuse = () => fs.makeDirectory(at(fixture, 'nope/child'), true);
      // ASSERT
      expect(refuse).toThrow();
      expect(fs.makeDirectory(at(fixture, 'dir'), true)).toBe('exists');
    });

    it('throws an error coded ENOENT for a write into a directory that does not exist', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const attempt = () => fs.write(at(fixture, 'nope/file.txt'), 'x');
      // ASSERT
      expect(attempt).toThrow(expect.objectContaining({ code: 'ENOENT' }));
    });
  });

  describe.each(adapters)('%s fs writes', (_name, make) => {
    it('moves nothing onto a path that exists, an empty directory included, and answers missing for an absent source', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      fs.makeDirectory(at(fixture, 'empty'), false);
      // ACT
      const answers = [
        fs.rename(at(fixture, 'dir'), at(fixture, 'node_modules')),
        fs.rename(at(fixture, 'dir'), at(fixture, 'empty')),
        fs.rename(at(fixture, 'nope'), at(fixture, 'elsewhere')),
      ];
      // ASSERT
      expect(answers).toEqual(['exists', 'exists', 'missing']);
      expect(fs.read(at(fixture, 'dir/b.txt'))).toEqual({ kind: 'text', text: 'b' });
      expect(fs.list(at(fixture, 'empty'))).toEqual([]);
    });

    it('refuses to write under an absent directory and answers no modification time for an absent path', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const refuse = () => fs.write(at(fixture, 'nope/child.json'), 'x');
      // ASSERT
      expect(refuse).toThrow();
      expect(fs.modifiedAt(at(fixture, 'nope'))).toBeUndefined();
    });
  });

  describe.each(adapters)('%s proc', (_name, make) => {
    it('reports a process that has finished as not alive', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.proc.isAlive(fixture.deadPid);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('reads no start time for a process that has finished', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.proc.startTime(fixture.deadPid);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('finds no tool that is not installed', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.proc.which('no-such-tool-anywhere', fixture.root);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe.each(adapters)('%s fs', (_name, make) => {
    it('reads no link target for a file or an absent path', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      const actual = [fs.readLink(at(fixture, 'a.txt')), fs.readLink(at(fixture, 'nope'))];
      // ASSERT
      expect(actual).toEqual([undefined, undefined]);
    });

    it('answers no real path for an absent path', () => {
      // ARRANGE
      const fixture = make();
      // ACT
      const actual = fixture.ports.fs.realPath(at(fixture, 'nope'));
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('removes an absent path without complaint and hands out distinct temporary directories', () => {
      // ARRANGE
      const fixture = make();
      const { fs } = fixture.ports;
      // ACT
      fs.remove(at(fixture, 'nope'));
      const first = fs.makeTemporaryDirectory('contract-');
      const second = fs.makeTemporaryDirectory('contract-');
      // ASSERT
      expect(first).not.toBe(second);
      fs.remove(first);
      fs.remove(second);
    });
  });

  describe.each(adapters)('%s machine', (_name, make) => {
    it('lets an extra override a variable and reports at least one core', () => {
      // ARRANGE
      const { machine } = make().ports;
      // ACT
      const actual = machine.baseEnvironment({ HOME: '/other' });
      // ASSERT
      expect(actual.HOME).toBe('/other');
      expect(machine.cores).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(machine.cpuTimes())).toBe(true);
    });
  });
});
