import { describe, expect, it } from 'vitest';
import { configDirectoryOf, dataDirectoryOf, stateDirectoryOf } from './state-directory.pure.ts';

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

  describe('dataDirectoryOf', () => {
    it('puts the data where no system cleans up on darwin, linux and win32', () => {
      // ARRANGE
      const linux = { platform: 'linux', home, variables: { XDG_DATA_HOME: '/var/data/han' } };
      const windows = { platform: 'win32', home: 'C:\\Users\\han', variables: { LOCALAPPDATA: 'D:\\Local' } };
      // ACT
      const actual = [{ platform: 'darwin', home, variables: {} }, linux, windows].map(dataDirectoryOf);
      // ASSERT
      expect(actual).toEqual([
        '~/Library/Application Support/hancrafted',
        '/var/data/han/hancrafted',
        'D:\\Local\\hancrafted\\data',
      ]);
    });
  });

  describe('configDirectoryOf', () => {
    it('puts the settings under an absolute XDG_CONFIG_HOME on darwin and linux', () => {
      // ARRANGE
      const variables = { XDG_CONFIG_HOME: '/etc/han' };
      // ACT
      const actual = ['darwin', 'linux'].map((platform) => configDirectoryOf({ platform, home, variables }));
      // ASSERT
      expect(actual).toEqual(['/etc/han/hancrafted', '/etc/han/hancrafted']);
    });

    it('puts the settings under APPDATA on win32', () => {
      // ARRANGE
      const environment = { platform: 'win32', home: 'C:\\Users\\han', variables: { APPDATA: 'D:\\Roaming' } };
      // ACT
      const actual = configDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('D:\\Roaming\\hancrafted');
    });
  });
});

describe('failure cases', () => {
  it.each([
    ['HANCRAFTED_STATE_DIRECTORY', stateDirectoryOf],
    ['HANCRAFTED_DATA_DIRECTORY', dataDirectoryOf],
  ] as const)('refuses a relative %s on every platform', (name, folderOf) => {
    // ARRANGE
    const relative = ['darwin', 'linux', 'win32'].flatMap((platform) =>
      ['records', './records', '~/records', ' /records'].map((folder) => ({ platform, folder })),
    );
    // ACT
    const asked = relative.map(
      ({ platform, folder }) =>
        () =>
          folderOf({ platform, home, variables: { [name]: folder } }),
    );
    // ASSERT
    for (const [index, ask] of asked.entries())
      expect(ask).toThrow(`${name} must be an absolute path, not "${relative[index]?.folder}"`);
  });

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

  describe('dataDirectoryOf', () => {
    it('falls back to a folder under the home on linux and win32', () => {
      // ARRANGE
      const windows = { platform: 'win32', home: 'C:\\Users\\han', variables: {} };
      // ACT
      const actual = [{ platform: 'linux', home, variables: {} }, windows].map(dataDirectoryOf);
      // ASSERT
      expect(actual).toEqual(['~/.local/share/hancrafted', 'C:\\Users\\han\\AppData\\Local\\hancrafted\\data']);
    });
  });

  describe('configDirectoryOf', () => {
    it('falls back to .config under the home on darwin and linux without XDG_CONFIG_HOME', () => {
      // ARRANGE
      const platforms = ['darwin', 'linux'];
      // ACT
      const actual = platforms.map((platform) => configDirectoryOf({ platform, home, variables: {} }));
      // ASSERT
      expect(actual).toEqual(['~/.config/hancrafted', '~/.config/hancrafted']);
    });

    it('falls back to AppData\\Roaming under the home on win32 without APPDATA', () => {
      // ARRANGE
      const environment = { platform: 'win32', home: 'C:\\Users\\han', variables: { XDG_CONFIG_HOME: '/etc/han' } };
      // ACT
      const actual = configDirectoryOf(environment);
      // ASSERT
      expect(actual).toBe('C:\\Users\\han\\AppData\\Roaming\\hancrafted');
    });
  });
});

describe('edge cases', () => {
  it('takes a path with a drive for absolute on win32 only', () => {
    // ARRANGE
    const variables = { HANCRAFTED_DATA_DIRECTORY: 'D:\\records' };
    // ACT
    const actual = dataDirectoryOf({ platform: 'win32', home, variables });
    const onLinux = () => dataDirectoryOf({ platform: 'linux', home, variables });
    // ASSERT
    expect(actual).toBe('D:\\records');
    expect(onLinux).toThrow('must be an absolute path');
  });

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

  describe('dataDirectoryOf', () => {
    it('lets HANCRAFTED_DATA_DIRECTORY win on every platform, and ignores an empty one', () => {
      // ARRANGE
      const platforms = ['darwin', 'win32', 'linux'];
      const under = (value: string) => (platform: string) =>
        dataDirectoryOf({ platform, home, variables: { HANCRAFTED_DATA_DIRECTORY: value } });
      // ACT
      const actual = [...platforms.map(under('/scratch/data')), under('')('darwin')];
      // ASSERT
      expect(actual).toEqual([
        '/scratch/data',
        '/scratch/data',
        '/scratch/data',
        '~/Library/Application Support/hancrafted',
      ]);
    });

    it('ignores an XDG_DATA_HOME that is empty or relative', () => {
      // ARRANGE
      const values = ['', 'data', './data'];
      // ACT
      const actual = values.map((XDG_DATA_HOME) =>
        dataDirectoryOf({ platform: 'linux', home, variables: { XDG_DATA_HOME } }),
      );
      // ASSERT
      expect(actual).toEqual(Array(values.length).fill('~/.local/share/hancrafted'));
    });
  });

  describe('configDirectoryOf', () => {
    it('ignores an XDG_CONFIG_HOME that is empty or relative', () => {
      // ARRANGE
      const values = ['', 'config', './config'];
      // ACT
      const actual = values.map((XDG_CONFIG_HOME) =>
        configDirectoryOf({ platform: 'linux', home, variables: { XDG_CONFIG_HOME } }),
      );
      // ASSERT
      expect(actual).toEqual(Array(values.length).fill('~/.config/hancrafted'));
    });
  });
});
