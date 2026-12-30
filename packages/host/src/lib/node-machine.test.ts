import { createServer, type Server } from 'node:net';
import { hostname, userInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { nodeMachine } from './node-machine.impure.ts';

describe('success cases', () => {
  describe('nodeMachine ids and environment', () => {
    it('hands out a distinct random id on every call', () => {
      // ARRANGE
      const machine = nodeMachine({});
      // ACT
      const ids = [machine.randomId(), machine.randomId()];
      // ASSERT
      expect(ids[0]).not.toBe(ids[1]);
      expect(ids[0]).toMatch(/^[0-9a-f]{8}-/);
    });

    it('leaves out the variables the omit predicate names', () => {
      // ARRANGE
      const machine = nodeMachine({ GIT_AUTHOR_NAME: 'a', CLAUDECODE: '1', KEEP: 'yes' });
      // ACT
      const actual = machine.baseEnvironment({}, (name) => name.startsWith('GIT_') || name === 'CLAUDECODE');
      // ASSERT
      expect(actual).toEqual({ KEEP: 'yes' });
    });
  });
  describe('nodeMachine free loopback port', () => {
    const listen = (port: number): Promise<Server> =>
      new Promise((resolve, reject) => {
        const server = createServer();
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => resolve(server));
      });

    it('hands out a port that is free to bind, and a different one while the first is held', async () => {
      // ARRANGE
      const machine = nodeMachine({});
      // ACT
      const first = await machine.freeLoopbackPort();
      const holder = await listen(first);
      const second = await machine.freeLoopbackPort();
      holder.close();
      // ASSERT
      expect(first).toBeGreaterThan(0);
      expect(second).not.toBe(first);
    });
  });
  describe('nodeMachine', () => {
    it('reports the platform of the process by default', () => {
      // ARRANGE
      const machine = nodeMachine({});
      // ACT
      const actual = machine.platform;
      // ASSERT
      expect(actual).toBe(process.platform);
    });

    it('listens for SIGINT and SIGTERM only while an interrupt handler is registered', () => {
      // ARRANGE
      const machine = nodeMachine({});
      const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
      // ACT
      const stop = machine.onInterrupt(() => undefined);
      const during = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
      stop();
      const after = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
      // ASSERT
      expect(during).toEqual(before.map((count) => count + 1));
      expect(after).toEqual(before);
    });

    it('tells the handler which signal arrived', () => {
      // ARRANGE
      const machine = nodeMachine({});
      const seen: string[] = [];
      const stop = machine.onInterrupt((signal) => seen.push(signal));
      // ACT
      process.emit('SIGTERM');
      process.emit('SIGINT');
      stop();
      // ASSERT
      expect(seen).toEqual(['SIGTERM', 'SIGINT']);
    });

    it('knows the home folders, the host and the user of this machine', () => {
      // ARRANGE
      const machine = nodeMachine({}, 'darwin', '/Users/octo');
      const known = [hostname(), userInfo().username];
      // ACT
      const { homes, host, user } = machine.names();
      // ASSERT
      expect(homes).toEqual(['/Users/octo', userInfo().homedir]);
      expect([host, user]).toEqual(known);
    });

    it('reports the platform it is given', () => {
      // ARRANGE
      const machine = nodeMachine({}, 'win32', 'C:\\Users\\han');
      // ACT
      const actual = machine.platform;
      // ASSERT
      expect(actual).toBe('win32');
    });
  });
});

describe('failure cases', () => {
  describe('nodeMachine', () => {
    it('derives the state directory from the platform it reports, not from the host it runs on', () => {
      // ARRANGE
      const machine = nodeMachine({ LOCALAPPDATA: 'D:\\Local' }, 'win32', 'C:\\Users\\han');
      // ACT
      const actual = machine.stateDirectory;
      // ASSERT
      expect(actual).toBe('D:\\Local\\hancrafted');
    });

    it('derives the config directory from the platform it reports, not from the host it runs on', () => {
      // ARRANGE
      const machine = nodeMachine({ APPDATA: 'D:\\Roaming' }, 'win32', 'C:\\Users\\han');
      // ACT
      const actual = machine.configDirectory;
      // ASSERT
      expect(actual).toBe('D:\\Roaming\\hancrafted');
    });
  });
});

describe('edge cases', () => {
  describe('nodeMachine', () => {
    it('keeps the cpu count and idle times of the real machine whatever platform it reports', () => {
      // ARRANGE
      const machine = nodeMachine({}, 'win32', 'C:\\Users\\han');
      // ACT
      const actual = [machine.cores, machine.cpuTimes().length];
      // ASSERT
      expect(actual[0]).toBeGreaterThanOrEqual(1);
      expect(actual[1]).toBe(actual[0]);
    });
  });
});
