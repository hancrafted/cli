import { describe, expect, it } from 'vitest';
import { stateDirectoryOf } from './state-directory.pure.ts';

const home = '~';

describe('success cases', () => {
  describe('stateDirectoryOf', () => {
    it('puts the state under Library/Caches on darwin', () => {
      // ARRANGE
      const environment = { platform: 'darwin', home, variables: {} };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('~/Library/Caches/hancrafted');
    });

    it('puts the state under LOCALAPPDATA on win32', () => {
      // ARRANGE
      const environment = { platform: 'win32', home: 'C:\\Users\\han', variables: { LOCALAPPDATA: 'D:\\Local' } };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('D:\\Local\\hancrafted');
    });

    it('puts the state under XDG_CACHE_HOME on linux', () => {
      // ARRANGE
      const environment = { platform: 'linux', home, variables: { XDG_CACHE_HOME: '/var/cache/han' } };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('/var/cache/han/hancrafted');
    });
  });
});

describe('failure cases', () => {
  describe('stateDirectoryOf', () => {
    it('falls back to AppData\\Local under the home on win32 without LOCALAPPDATA', () => {
      // ARRANGE
      const environment = { platform: 'win32', home: 'C:\\Users\\han', variables: {} };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('C:\\Users\\han\\AppData\\Local\\hancrafted');
    });

    it('falls back to .cache under the home on linux without XDG_CACHE_HOME', () => {
      // ARRANGE
      const environment = { platform: 'linux', home, variables: {} };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('~/.cache/hancrafted');
    });
  });
});

describe('edge cases', () => {
  describe('stateDirectoryOf', () => {
    it('lets HANCRAFTED_STATE_DIRECTORY win on every platform', () => {
      // ARRANGE
      const variables = { HANCRAFTED_STATE_DIRECTORY: '/scratch/state', LOCALAPPDATA: 'D:\\Local' };
      // ACT
      const actual = ['darwin', 'win32', 'linux'].map((platform) => stateDirectoryOf({ platform, home, variables }));
      // ASSERT
      expect(actual).toEqual(['/scratch/state', '/scratch/state', '/scratch/state']);
    });

    it('ignores an empty HANCRAFTED_STATE_DIRECTORY', () => {
      // ARRANGE
      const environment = { platform: 'darwin', home, variables: { HANCRAFTED_STATE_DIRECTORY: '' } };
      // ACT
      const actual = stateDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('~/Library/Caches/hancrafted');
    });
  });
});
