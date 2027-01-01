import { describe, expect, it } from 'vitest';

import { testArgs } from './load.pure.ts';

describe('success cases', () => {
  describe('testArgs', () => {
    it('caps workers at the lease', () => {
      // ARRANGE
      const lease = { cpu: 3 };
      // ACT
      const actual = testArgs(lease);
      // ASSERT
      expect(actual).toEqual(['--maxWorkers=3']);
    });

    it('asks for the json report beside the default one', () => {
      // ARRANGE
      const lease = { cpu: 2 };
      // ACT
      const actual = testArgs(lease, '/tmp/r.json');
      // ASSERT
      expect(actual.slice(1)).toEqual(['--reporter=default', '--reporter=json', '--outputFile.json=/tmp/r.json']);
    });
  });
});

describe('failure cases', () => {
  describe('testArgs', () => {
    it('never passes a test timeout, which would override the one the project sets', () => {
      // ARRANGE
      const leases = [{ cpu: 1 }, { cpu: 8 }];
      // ACT
      const actual = leases.flatMap((lease) => testArgs(lease, '/tmp/r.json'));
      // ASSERT
      expect(actual.filter((arg) => /timeout/i.test(arg))).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('testArgs', () => {
    it('asks for no report when there is no report file', () => {
      // ARRANGE
      const lease = { cpu: 1 };
      // ACT
      const actual = testArgs(lease, undefined);
      // ASSERT
      expect(actual).toEqual(['--maxWorkers=1']);
    });
  });
});
