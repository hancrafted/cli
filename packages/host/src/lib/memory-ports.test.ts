import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { memoryPorts } from './memory-ports.impure.ts';

const cwd = '/repo' as AbsolutePath;

describe('success cases', () => {
  describe('memoryPorts', () => {
    it('records every process request in order and answers silently by default', async () => {
      // ARRANGE
      const ports = memoryPorts();
      const environment = ports.machine.baseEnvironment();
      // ACT
      const first = await ports.proc.run({ command: 'a', args: ['1'], cwd, environment, output: 'capture' });
      await ports.proc.run({ command: 'b', args: [], cwd, environment, output: 'inherit' });
      // ASSERT
      expect(first).toEqual({ code: 0, stdout: '', stderr: '', milliseconds: 0 });
      expect(ports.ran().map((request) => request.command)).toEqual(['a', 'b']);
    });

    it('calls every registered interrupt handler once per interrupt() until it is unregistered', () => {
      // ARRANGE
      const ports = memoryPorts();
      const seen: string[] = [];
      const stop = ports.machine.onInterrupt(() => seen.push('first'));
      ports.machine.onInterrupt(() => seen.push('second'));
      // ACT
      ports.interrupt();
      stop();
      ports.interrupt();
      // ASSERT
      expect(seen).toEqual(['first', 'second', 'second']);
    });

    it('hands the handler SIGINT unless interrupt() names another signal', () => {
      // ARRANGE
      const ports = memoryPorts();
      const seen: string[] = [];
      ports.machine.onInterrupt((signal) => seen.push(signal));
      // ACT
      ports.interrupt();
      ports.interrupt('SIGTERM');
      // ASSERT
      expect(seen).toEqual(['SIGINT', 'SIGTERM']);
    });

    it('hands out a different loopback port on every call', async () => {
      // ARRANGE
      const { machine } = memoryPorts();
      // ACT
      const ports = [await machine.freeLoopbackPort(), await machine.freeLoopbackPort()];
      // ASSERT
      expect(ports[0]).not.toBe(ports[1]);
    });

    it('reports darwin as its platform unless the seed names another', () => {
      // ARRANGE
      const seeded = memoryPorts({ platform: 'win32' });
      // ACT
      const actual = [memoryPorts().machine.platform, seeded.machine.platform];
      // ASSERT
      expect(actual).toEqual(['darwin', 'win32']);
    });

    it('keeps its settings under /config unless the seed names another folder', () => {
      // ARRANGE
      const seeded = memoryPorts({ configDirectory: '/elsewhere' });
      // ACT
      const actual = [memoryPorts().machine.configDirectory, seeded.machine.configDirectory];
      // ASSERT
      expect(actual).toEqual(['/config', '/elsewhere']);
    });

    it('lets a response write a file the code under test then reads', async () => {
      // ARRANGE
      const respond = (_request: unknown, files: { write(path: string, text: string): void }) => {
        files.write('/out/report.json', '{}');
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      };
      const ports = memoryPorts({ respond });
      // ACT
      await ports.proc.run({
        command: 'a',
        args: [],
        cwd,
        environment: ports.machine.baseEnvironment(),
        output: 'capture',
      });
      // ASSERT
      expect(ports.fs.read('/out/report.json' as AbsolutePath)).toEqual({ kind: 'text', text: '{}' });
    });
  });
});

describe('failure cases', () => {
  describe('memoryPorts', () => {
    it('reports only its own pid alive unless the seed says otherwise', () => {
      // ARRANGE
      const own = memoryPorts({ pid: 7 }).proc;
      const seeded = memoryPorts({ pid: 7, isAlive: (pid) => pid === 9 }).proc;
      // ACT
      const actual = [own.isAlive(7), own.isAlive(9), seeded.isAlive(9)];
      // ASSERT
      expect(actual).toEqual([true, false, true]);
    });

    it('finds no tool the seed does not install, and a seeded PATH tool by its name', () => {
      // ARRANGE
      const ports = memoryPorts({ tools: { git: '/usr/bin/git' } });
      // ACT
      const actual = [ports.proc.which('git', cwd), ports.proc.which('fallow', cwd)];
      // ASSERT
      expect(actual).toEqual(['/usr/bin/git', undefined]);
    });
  });
});

describe('edge cases', () => {
  describe('memoryPorts', () => {
    it('runs a repeating task at each period boundary with the clock reading that boundary', async () => {
      // ARRANGE
      const { clock } = memoryPorts({ startedAt: 100 });
      const seen: number[] = [];
      clock.repeat(10, () => seen.push(clock.now()));
      // ACT
      await clock.sleep(25);
      // ASSERT
      expect(seen).toEqual([110, 120]);
      expect(clock.now()).toBe(125);
    });

    it('replays the seeded cpu samples and repeats the last one', () => {
      // ARRANGE
      const first = [{ idle: 1, busy: 1 }];
      const second = [{ idle: 2, busy: 5 }];
      const { machine } = memoryPorts({ cpuTimes: [first, second] });
      // ACT
      const actual = [machine.cpuTimes(), machine.cpuTimes(), machine.cpuTimes()];
      // ASSERT
      expect(actual).toEqual([first, second, second]);
    });

    it('starts the clock where the seed says and moves it only by sleeping', async () => {
      // ARRANGE
      const { clock } = memoryPorts({ startedAt: 1_000 });
      // ACT
      await clock.sleep(50);
      // ASSERT
      expect(clock.now()).toBe(1_050);
    });
  });
});
