import { describe, expect, it } from 'vitest';
import { testArgs } from './load.pure.ts';

describe('success cases', () => {
  describe('testArgs', () => {
    it('caps workers at the lease and keeps the idle timeout when the machine is idle', () => {
      // ARRANGE
      const lease = { cpu: 3, timeoutScale: 1 };
      // ACT
      const actual = testArgs(lease);
      // ASSERT
      expect(actual).toEqual(['--maxWorkers=3', '--testTimeout=5000']);
    });

    it('asks for the json report beside the default one', () => {
      // ARRANGE
      const lease = { cpu: 2, timeoutScale: 1 };
      // ACT
      const actual = testArgs(lease, '/tmp/r.json');
      // ASSERT
      expect(actual.slice(2)).toEqual(['--reporter=default', '--reporter=json', '--outputFile.json=/tmp/r.json']);
    });
  });
});

describe('failure cases', () => {
  describe('testArgs', () => {
    it('stretches the timeout with the load', () => {
      // ARRANGE
      const lease = { cpu: 2, timeoutScale: 2 };
      // ACT
      const actual = testArgs(lease);
      // ASSERT
      expect(actual).toContain('--testTimeout=10000');
    });
  });
});

describe('edge cases', () => {
  describe('testArgs', () => {
    it('never waits longer than the ceiling however loaded the machine is', () => {
      // ARRANGE
      const lease = { cpu: 1, timeoutScale: 66 };
      // ACT
      const actual = testArgs(lease);
      // ASSERT
      expect(actual).toContain('--testTimeout=20000');
    });
  });
});
