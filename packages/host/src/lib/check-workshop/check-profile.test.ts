import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '@hancrafted/kernel';
import { checkProfile, openSearchPath } from './check-profile.pure.ts';

const path = (text: string) => text as AbsolutePath;

const paths = {
  home: path('/Users/someone'),
  accountHome: '/Users/account',
  root: path('/private/var/folders/aa/T/iso-1/copy'),
  sources: [path('/Users/someone/project')],
};

const TAG = '3c17c25e-8b4a-4e73-9af1-06fb22f07cf6';

const QUIET_REFUSALS = [
  '(deny file-write-data (literal "/dev/tty") (with no-report))',
  '(deny mach-lookup (global-name "com.apple.logd") (global-name "com.apple.diagnosticd") (global-name "com.apple.coreservices.launchservicesd") (with no-report))',
  '(deny file-read-data (literal "/Users/account/.CFUserTextEncoding") (literal "/Users/account/Library/Preferences/.GlobalPreferences.plist") (literal "/Users/account/Library/Preferences/.GlobalPreferences_m.plist") (prefix "/Users/account/Library/Preferences/ByHost/.GlobalPreferences.") (with no-report))',
  '(deny system-info (info-type "net.link.addr") (info-type "vfs.disk-space") (with no-report))',
];

const linesOf = (profile: string): string[] => profile.trimEnd().split('\n');

describe('success cases', () => {
  it('reports each refusal under the tag, except four rules for harmless tools that stay refusals', () => {
    // ARRANGE
    const tagged = `(with message "${TAG}"))`;
    // ACT
    const denying = linesOf(checkProfile(paths, TAG)).filter((line) => line.startsWith('(deny '));
    // ASSERT
    expect(denying.filter((line) => !line.endsWith(tagged))).toEqual(QUIET_REFUSALS);
    expect(denying[0]).toBe(`(deny default ${tagged}`);
    expect(denying.length).toBeGreaterThan(QUIET_REFUSALS.length + 4);
  });

  it('keeps the folders of PATH that a check can read', () => {
    // ARRANGE
    const searchPath = '/tools/usr/bin:/opt/homebrew/bin:/usr/bin:/bin';
    // ACT
    const actual = openSearchPath(searchPath, paths.home);
    // ASSERT
    expect(actual).toBe(searchPath);
  });
});

describe('failure cases', () => {
  it('opens no host, no port and no service of the keychain', () => {
    // ARRANGE
    const socketInCopy = `(allow network-outbound (remote unix-socket (subpath "${paths.root}")))`;
    // ACT
    const profile = checkProfile(paths, TAG);
    // ASSERT
    expect(linesOf(profile).filter((line) => line.startsWith('(allow network-outbound'))).toEqual([socketInCopy]);
    expect(profile).not.toContain('SecurityServer');
  });

  it('drops each folder of PATH that is closed, because a program in it cannot start', () => {
    // ARRANGE
    const closed = ['/Users/someone/.local/bin', '/Users/other/bin', '/private/tmp/bin', '/elsewhere/home/bin'];
    // ACT
    const actual = openSearchPath([...closed, '/usr/bin'].join(':'), path('/elsewhere/home'));
    // ASSERT
    expect(actual).toBe('/usr/bin');
  });
});

describe('edge cases', () => {
  it('keeps a folder of PATH whose name only starts like a closed one', () => {
    // ARRANGE
    const searchPath = '/Users-shared/bin:/opt/bin';
    // ACT
    const actual = openSearchPath(searchPath, path('/opt/bi'));
    // ASSERT
    expect(actual).toBe(searchPath);
  });

  it('writes a home with a quote as one string, so it adds no rule', () => {
    // ARRANGE
    const home = path('/Users/a") (allow default) ("b');
    // ACT
    const actual = checkProfile({ ...paths, home, accountHome: home }, TAG);
    // ASSERT
    expect(linesOf(actual).filter((line) => line.startsWith('(allow default)'))).toEqual([]);
    expect(actual).toContain('(literal "/Users/a\\") (allow default) (\\"b/.CFUserTextEncoding")');
  });
});
