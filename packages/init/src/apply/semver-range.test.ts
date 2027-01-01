import { describe, expect, it } from 'vitest';

import { satisfies } from './semver-range.pure.ts';

describe('success cases', () => {
  describe('satisfies', () => {
    it.each([
      ['8.0.0', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['6.4.0', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['7.9.9', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['5.1.2', '>=5.1.2 <5.2.0'],
      ['5.1.9', '>=5.1.2 <5.2.0'],
      ['1.2.3', '1.2.3'],
      ['1.2.3', '=1.2.3'],
      ['1.2.3', 'v1.2.3'],
      ['1.9.0', '^1.2.3'],
      ['0.2.9', '^0.2.3'],
      ['0.0.3', '^0.0.3'],
      ['1.2.9', '~1.2.3'],
      ['1.9.0', '~1'],
      ['1.2.0', '~1.2'],
      ['2.0.0', '>1.9.9'],
      ['1.0.0', '<=1.0.0'],
      ['0.9.9', '<1.0.0'],
      ['7.4.1', '7'],
      ['7.1.0', '7.1'],
      ['7.4.1', '7.x'],
      ['7.1.4', '7.1.x'],
      ['7.4.1', '7.*'],
      ['3.0.0', '*'],
      ['3.0.0', ''],
      ['3.0.0', 'x'],
      ['1.2.3', '>= 1.2.3 < 2'],
      ['2.0.0', '>=1.0.0 <1.5.0 || >=2.0.0'],
      ['1.3.0', '^1.2'],
      ['0.2.5', '^0.2'],
      ['0.0.7', '^0.0'],
      ['2.0.0', '>1'],
      ['1.9.9', '<=1'],
      ['1.2.9', '<=1.2'],
      ['1.3.0', '>1.2'],
      ['1.2.3-beta.1', '1.2.3-beta.1'],
      ['1.2.3+build.5', '^1.2.0'],
    ])('%s satisfies %s', (version, range) => {
      // ARRANGE
      // ACT
      const result = satisfies(version, range);
      // ASSERT
      expect(result).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('satisfies', () => {
    it.each([
      ['5.4.0', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['6.3.9', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['9.0.0', '^6.4.0 || ^7.0.0 || ^8.0.0'],
      ['5.2.0', '>=5.1.2 <5.2.0'],
      ['5.1.1', '>=5.1.2 <5.2.0'],
      ['1.2.4', '1.2.3'],
      ['2.0.0', '^1.2.3'],
      ['0.3.0', '^0.2.3'],
      ['0.0.4', '^0.0.3'],
      ['1.3.0', '~1.2.3'],
      ['2.0.0', '~1'],
      ['1.9.9', '>1.9.9'],
      ['1.0.1', '<=1.0.0'],
      ['1.0.0', '<1.0.0'],
      ['8.0.0', '7'],
      ['7.2.0', '7.1'],
      ['6.9.9', '7.x'],
      ['0.3.0', '^0.2'],
      ['0.1.0', '^0.0'],
      ['1.9.9', '>1'],
      ['2.0.0', '<=1'],
      ['1.2.9', '>1.2'],
      ['1.2.3', '<x'],
      ['1.2.3', '>*'],
    ])('%s does not satisfy %s', (version, range) => {
      // ARRANGE
      // ACT
      const result = satisfies(version, range);
      // ASSERT
      expect(result).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('satisfies', () => {
    it.each([
      ['1.2.3-beta.1', '^1.2.0'],
      ['1.2.3-beta.1', '>=1.0.0'],
      ['1.2.3-beta.1', '*'],
      ['1.2.3-beta.1', '1.2.3-beta.2'],
      ['1.2.3-beta.1', '1.2.3'],
    ])('reads the prerelease %s as outside %s, matching only an exact version', (version, range) => {
      // ARRANGE
      // ACT
      const result = satisfies(version, range);
      // ASSERT
      expect(result).toBe(false);
    });

    it.each([
      ['1.2.3', 'latest'],
      ['1.2.3', 'next'],
      ['1.2.3', '1.0.0 - 2.0.0'],
      ['1.2.3', '>=1.2.3 ||'],
      ['1.2.3', '^^1.2.3'],
      ['1.2.3', 'npm:other@1.2.3'],
      ['not-a-version', '*'],
      ['1.2', '^1.0.0'],
    ])('reads the version %s against the unparsable range %s as not satisfied', (version, range) => {
      // ARRANGE
      // ACT
      const result = satisfies(version, range);
      // ASSERT
      expect(result).toBe(false);
    });
  });
});
