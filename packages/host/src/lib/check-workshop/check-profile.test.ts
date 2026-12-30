import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '@hancrafted/kernel';
import { checkProfile, openSearchPath } from './check-profile.pure.ts';

const path = (text: string) => text as AbsolutePath;

const paths = {
  home: path('/Users/someone'),
  accountHome: '/Users/account',
  root: path('/private/var/folders/aa/T/iso-1/copy'),
  sources: [path('/Users/someone/project')],
  askedByUs: ['/Users/account/bin/started us'],
};

const TAG = '3c17c25e-8b4a-4e73-9af1-06fb22f07cf6';

const QUIET_REFUSALS = [
  '(deny file-write-data (literal "/dev/tty") (with no-report))',
  '(deny mach-lookup (global-name "com.apple.logd") (global-name "com.apple.diagnosticd") (global-name "com.apple.coreservices.launchservicesd") (global-name "com.apple.system.notification_center") (global-name "com.apple.SystemConfiguration.DNSConfiguration") (with no-report))',
  '(deny file-read-data (literal "/Users/account/.CFUserTextEncoding") (literal "/Users/account/Library/Preferences/.GlobalPreferences.plist") (literal "/Users/account/Library/Preferences/.GlobalPreferences_m.plist") (prefix "/Users/account/Library/Preferences/ByHost/.GlobalPreferences.") (with no-report))',
  '(deny system-info (info-type "net.link.addr") (info-type "vfs.disk-space") (with no-report))',
  '(deny syscall-unix (syscall-number 142) (with no-report))',
  '(deny sysctl-read (sysctl-name "net.routetable.0.0.3.0") (with no-report))',
];

const REPORTED_RULES = [
  '(deny process-exec* (file-mode #o4000) (file-mode #o2000) (literal "/usr/bin/sandbox-exec") (literal "/bin/launchctl")',
  '(deny system-mac-syscall (mac-syscall-number 0)',
  '(deny file-write-setugid',
  '(deny ipc-posix-sem*',
  '(deny syscall-unix (syscall-number 251) (syscall-number 252) (syscall-number 253) (syscall-number 255) (syscall-number 259) (syscall-number 265) (syscall-number 268) (syscall-number 270)',
  '(deny process-info*',
  '(deny iokit-get-properties',
  '(deny nvram*',
  '(deny sysctl-read (sysctl-name "kern.uuid") (sysctl-name "kern.hostid") (sysctl-name "kern.bootuuid") (sysctl-name "kern.apfsprebootuuid") (sysctl-name "kern.bootsessionuuid") (sysctl-name-prefix "net.")',
  '(deny mach-lookup (global-name "com.apple.SystemConfiguration.configd")',
  '(deny socket-ioctl',
  '(deny file-read-data (subpath "/Library/Preferences/SystemConfiguration") (subpath "/Library/Logs") (subpath "/Library/Application Support/CrashReporter") (subpath "/Library/Catacomb") (subpath "/private/var/db/diagnostics") (subpath "/private/var/db/com.apple.modelcatalog") (subpath "/private/var/log") (literal "/Library/Preferences") (literal "/Library/Preferences/com.apple.powerd.charging.plist") (literal "/private/var/run/bootSessionMA.txt")',
];

const linesOf = (profile: string): string[] => profile.trimEnd().split('\n');

describe('success cases', () => {
  it('reports each refusal under the tag, except six rules for harmless tools that stay refusals', () => {
    // ARRANGE
    const tagged = `(with message "${TAG}"))`;
    // ACT
    const denying = linesOf(checkProfile(paths, TAG)).filter((line) => line.startsWith('(deny '));
    // ASSERT
    expect(denying.filter((line) => !line.endsWith(tagged))).toEqual(QUIET_REFUSALS);
    expect(denying[0]).toBe(`(deny default ${tagged}`);
    expect(denying.length).toBeGreaterThan(QUIET_REFUSALS.length + 4);
  });

  it('refuses under the tag what macOS would refuse in silence, keep for the next run or tell about this Mac', () => {
    // ARRANGE
    const expected = REPORTED_RULES.map((rule) => `${rule} (with message "${TAG}"))`);
    // ACT
    const actual = linesOf(checkProfile(paths, TAG));
    // ASSERT
    expect(actual).toEqual(expect.arrayContaining(expected));
    const ofOthers = REPORTED_RULES.indexOf('(deny process-info*');
    expect(actual[actual.indexOf(expected[ofOthers] ?? '') + 1]).toBe('(allow process-info* (target same-sandbox))');
  });

  it('reports a question about a name in a closed folder, but not in the one that holds the clone', () => {
    // ARRANGE
    const folders = [
      '/Library/Keychains',
      '/Users',
      '/Volumes',
      '/private/tmp',
      '/private/var/tmp',
      '/System/Volumes/Data',
      '/Users/someone',
      '/Users/account',
      '/Users/someone/project',
    ];
    const asked = folders.map((folder) => `(subpath "${folder}")`).join(' ');
    // ACT
    const actual = linesOf(checkProfile(paths, TAG)).filter((line) => line.startsWith('(allow file-test-existence'));
    // ASSERT
    expect(actual[0]).toBe(`(allow file-test-existence ${asked} (with report) (with message "${TAG}"))`);
    expect(actual[1]).toContain('(literal "/Users/account/.CFUserTextEncoding")');
    expect(actual[1]).toContain('(literal "/Users/account/bin/started us")');
    expect(actual[1]).not.toContain('project');
    expect(actual).toHaveLength(3);
  });

  it('asks for no report about the clone and the folders above it, also below the home folder', () => {
    // ARRANGE
    const root = path('/Users/account/tmp/iso-1/copy');
    const above = ['/Users/account/tmp/iso-1', '/Users/account/tmp', '/Users/account', '/Users', '/'];
    const literals = above.map((folder) => `(literal "${folder}")`).join(' ');
    // ACT
    const actual = linesOf(checkProfile({ ...paths, root }, TAG)).filter((line) =>
      line.startsWith('(allow file-test-existence'),
    );
    // ASSERT
    expect(actual[0]).toContain('(subpath "/Users/account")');
    expect(actual[1]).toContain(`(subpath "${root}")`);
    expect(actual[1]).toContain(literals);
    expect(actual[1]).not.toContain('(subpath "/Users/account/tmp")');
    expect(actual[1]).not.toContain('(subpath "/Users/account/tmp/iso-1")');
  });

  it('asks for no report about the package files that npm looks for above the clone', () => {
    // ARRANGE
    const root = path('/tools/iso-1/copy');
    // ACT
    const actual = linesOf(checkProfile({ ...paths, root }, TAG));
    // ASSERT
    expect(actual).toContain(
      '(allow file-test-existence (literal "/tools/iso-1/package.json") (subpath "/tools/iso-1/node_modules") (literal "/tools/package.json") (subpath "/tools/node_modules") (literal "/package.json") (subpath "/node_modules"))',
    );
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
