import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AbsolutePath, ProcessEnvironment } from '@hancrafted/kernel';
import { nodeMachine } from './node-machine.impure.ts';
import { createNodeProc } from './node-proc.impure.ts';

const cwd = process.cwd() as AbsolutePath;
const nodeProc = createNodeProc(process.platform);
const windowsProc = createNodeProc('win32');
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function toolsFixture(files: readonly string[]): AbsolutePath {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'node-proc-which-'))) as AbsolutePath;
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true });
  for (const file of files) {
    writeFileSync(join(root, 'node_modules', '.bin', file), '#!/bin/sh\n');
    chmodSync(join(root, 'node_modules', '.bin', file), 0o755);
  }
  return root;
}

function scriptFile(source: string): string {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'node-proc-script-')));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, 'script.js'), source);
  return join(directory, 'script.js');
}

const environment = (variables: Record<string, string>): ProcessEnvironment =>
  nodeMachine({}).baseEnvironment(variables);
const node = (script: string, env: ProcessEnvironment, input?: string) =>
  nodeProc.run({ command: process.execPath, args: ['-e', script], cwd, environment: env, output: 'capture', input });
const nodeWithin = (script: string, timeoutMilliseconds: number, killGraceMilliseconds?: number) =>
  nodeProc.run({
    command: process.execPath,
    args: ['-e', script],
    cwd,
    environment: environment({}),
    output: 'capture',
    timeoutMilliseconds,
    killGraceMilliseconds,
  });
const SLEEP_FOREVER = 'setInterval(() => undefined, 1000)';
const IGNORE_SIGTERM = "process.on('SIGTERM', () => undefined); setInterval(() => undefined, 1000)";

const COUNT_STDIN =
  "let n = 0; process.stdin.on('data', (d) => (n += d.length)); process.stdin.on('end', () => console.log('read ' + n))";

describe('success cases', () => {
  describe('nodeProc.run', () => {
    it('hands the child a closed stdin when no input is given, which archgate would otherwise read as its file list', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node(COUNT_STDIN, env);
      // ASSERT
      expect(actual.stdout).toBe('read 0\n');
    });

    it('pipes the given input to the child', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node(COUNT_STDIN, env, 'abcd');
      // ASSERT
      expect(actual.stdout).toBe('read 4\n');
    });
  });

  describe('nodeProc.run with a timeout', () => {
    it('reports a child that finishes inside the timeout as not timed out', async () => {
      // ARRANGE
      const script = "process.stdout.write('done')";
      // ACT
      const actual = await nodeWithin(script, 60_000);
      // ASSERT
      expect([actual.code, actual.stdout, actual.timedOut]).toEqual([0, 'done', false]);
    });

    it('ends a child that outlives the timeout and reports it timed out', async () => {
      // ARRANGE
      const timeoutMilliseconds = 200;
      // ACT
      const actual = await nodeWithin(SLEEP_FOREVER, timeoutMilliseconds);
      // ASSERT
      expect([actual.code, actual.timedOut]).toEqual([null, true]);
    });

    it('kills a child that ignores SIGTERM once the grace period passes', async () => {
      // ARRANGE
      const grace = 200;
      // ACT
      const actual = await nodeWithin(IGNORE_SIGTERM, 200, grace);
      // ASSERT
      expect([actual.code, actual.timedOut]).toEqual([null, true]);
    });

    it('leaves no process of the child group behind once it closes', async () => {
      // ARRANGE
      const script = `const child = require('node:child_process').spawn(process.execPath, ['-e', '${SLEEP_FOREVER}'], { stdio: 'ignore' }); process.stdout.write(String(child.pid)); process.exit(0)`;
      // ACT
      const actual = await nodeWithin(script, 60_000);
      // ASSERT
      const straggler = Number(actual.stdout);
      await new Promise((settled) => setTimeout(settled, 300));
      expect(nodeProc.isAlive(straggler)).toBe(false);
    });
  });

  describe('createNodeProc on win32', () => {
    it('runs the command line through a shell, which a .cmd shim needs', async () => {
      // ARRANGE
      const request = { command: 'exit', args: ['3'], cwd, environment: environment({}), output: 'capture' } as const;
      // ACT
      const actual = await windowsProc.run(request);
      // ASSERT
      expect(actual.code).toBe(3);
    });

    it('finds the .cmd shim of a tool under node_modules/.bin, not the extensionless script', () => {
      // ARRANGE
      const root = toolsFixture(['vitest', 'vitest.cmd']);
      // ACT
      const actual = windowsProc.which('vitest', root);
      // ASSERT
      expect(actual).toBe(join(root, 'node_modules', '.bin', 'vitest.cmd'));
    });
  });
});

describe('failure cases', () => {
  describe('nodeProc.run', () => {
    it('reports no timedOut field for a request without a timeout', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node('', env);
      // ASSERT
      expect(actual.timedOut).toBeUndefined();
    });

    it('rejects when the command does not exist', async () => {
      // ARRANGE
      const request = {
        command: 'no-such-command-anywhere',
        args: [],
        cwd,
        environment: environment({}),
        output: 'capture',
      } as const;
      // ACT
      const actual = nodeProc.run(request);
      // ASSERT
      await expect(actual).rejects.toThrow(/ENOENT/);
    });

    it('uses no shell on a platform other than win32, so a shell builtin is not found', async () => {
      // ARRANGE
      const request = { command: 'exit', args: ['3'], cwd, environment: environment({}), output: 'capture' } as const;
      // ACT
      const actual = createNodeProc('linux').run(request);
      // ASSERT
      await expect(actual).rejects.toThrow(/ENOENT/);
    });

    it('finds no extensionless script on win32, where only a .cmd or .exe can run', () => {
      // ARRANGE
      const root = toolsFixture(['vitest']);
      // ACT
      const actual = [windowsProc.which('vitest', root), nodeProc.which('vitest', root)];
      // ASSERT
      expect(actual).toEqual([undefined, join(root, 'node_modules', '.bin', 'vitest')]);
    });

    it('reports the exit code of a failing child and null for a child killed by a signal', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const exited = await node('process.exit(7)', env);
      const killed = await node("process.kill(process.pid, 'SIGKILL')", env);
      // ASSERT
      expect([exited.code, killed.code]).toEqual([7, null]);
    });
  });
});

describe('edge cases', () => {
  describe('nodeProc.startTime', () => {
    it('reports one UTC start time for a process whatever TZ the caller runs under', () => {
      // ARRANGE
      const zones = ['Asia/Tokyo', 'UTC', 'America/Los_Angeles'];
      const before = process.env.TZ;
      cleanups.push(() => {
        if (before === undefined) delete process.env.TZ;
        else process.env.TZ = before;
      });
      // ACT
      const actual = zones.map((zone) => {
        process.env.TZ = zone;
        return nodeProc.startTime(process.pid, 'UTC');
      });
      // ASSERT
      expect(new Set(actual).size).toBe(1);
      expect(actual[0]).toEqual(expect.any(String));
    });
  });

  describe('nodeProc.run', () => {
    it('gives the child the environment it is handed and none of the parent', async () => {
      // ARRANGE
      const env = environment({ ONLY_THIS: 'yes' });
      // ACT
      const actual = await node('process.stdout.write(`${process.env.ONLY_THIS} ${process.env.HOME}`)', env);
      // ASSERT
      expect(actual.stdout).toBe('yes undefined');
    });

    it('hands the win32 child one copy of PATH however its name is cased, the last one winning', async () => {
      // ARRANGE
      const env = environment({ Path: '/first', PATH: '/second' });
      const script = scriptFile(
        "process.stdout.write(Object.entries(process.env).filter(([k]) => k.toUpperCase() === 'PATH').join())",
      );
      // ACT
      const actual = await windowsProc.run({
        command: process.execPath,
        args: [script],
        cwd,
        environment: env,
        output: 'capture',
      });
      // ASSERT
      expect(actual.stdout).toBe('PATH,/second');
    });

    it('reports the exit code of a child that ends before it read its input', async () => {
      // ARRANGE
      const moreThanAPipeHolds = 'x'.repeat(4_000_000);
      const script = "require('node:fs').closeSync(0); setTimeout(() => process.exit(3), 50)";
      // ACT
      const actual = await node(script, environment({}), moreThanAPipeHolds);
      // ASSERT
      expect(actual.code).toBe(3);
    });

    it('runs the child in the cwd it is given', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node('process.stdout.write(process.cwd())', env);
      // ASSERT
      expect(actual.stdout).toBe(cwd);
    });
  });
});
