import { describe, expect, it } from 'vitest';

import { npmPlaceholdersOf } from './npm-placeholders.pure.ts';

const NPM_INIT = { name: 'app', version: '1.0.0', main: 'index.js', license: 'ISC', type: 'commonjs' };

describe('success cases', () => {
  describe('npmPlaceholdersOf', () => {
    it('names type commonjs and main index.js in a project without JavaScript files', () => {
      // ARRANGE
      const manifest = NPM_INIT;
      // ACT
      const actual = npmPlaceholdersOf(manifest, false);
      // ASSERT
      expect(actual).toEqual({ type: 'commonjs', main: 'index.js' });
    });
  });
});

describe('failure cases', () => {
  describe('npmPlaceholdersOf', () => {
    it('names nothing in a project that holds JavaScript files, which may rely on both', () => {
      // ARRANGE
      const manifest = NPM_INIT;
      // ACT
      const actual = npmPlaceholdersOf(manifest, true);
      // ASSERT
      expect(actual).toEqual({});
    });
  });
});

describe('edge cases', () => {
  describe('npmPlaceholdersOf', () => {
    it('names only the values npm init writes, not a main or type the project chose', () => {
      // ARRANGE
      const manifest = { name: 'app', main: 'dist/index.js', type: 'module' };
      // ACT
      const actual = npmPlaceholdersOf(manifest, false);
      // ASSERT
      expect(actual).toEqual({});
    });
  });
});
