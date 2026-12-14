import { describe, expect, it } from 'vitest';
import { nodeMachine } from './node-machine.impure.ts';

describe('success cases', () => {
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
