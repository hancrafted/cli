import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { ProfilePaths } from './isolation.types.ts';
import { sandboxProfile } from './sandbox-profile.pure.ts';

const path = (text: string) => text as AbsolutePath;

const paths: ProfilePaths = {
  home: path('/Users/someone'),
  root: path('/private/var/folders/aa/T/iso-1/copy'),
  sources: [path('/Users/someone/project')],
  loopbackPorts: [5000],
  systemServices: [],
};

const PROFILE_OF_AN_AGENT = `(version 1)
(deny default)
(allow process-exec)
(allow process-fork)
(allow signal (target same-sandbox))
(allow process-info* (target same-sandbox))
(allow sysctl-read)
(allow ipc-posix-sem)
(allow ipc-posix-shm-read* (ipc-posix-name "apple.shm.notification_center"))
(allow pseudo-tty)
(allow file-read* file-write* file-ioctl (literal "/dev/ptmx"))
(allow file-read* file-write* file-ioctl (require-all (regex #"^/dev/ttys[0-9]+$") (extension "com.apple.sandbox.pty")))
(allow file-write-data file-ioctl (literal "/dev/dtracehelper"))
(allow file-write* (literal "/dev/null") (literal "/dev/zero"))
(allow file-write-data (subpath "/dev/fd"))
(allow mach-lookup (global-name "com.apple.FSEvents") (global-name "com.apple.SystemConfiguration.DNSConfiguration") (global-name "com.apple.SystemConfiguration.configd") (global-name "com.apple.bsd.dirhelper") (global-name "com.apple.system.notification_center") (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.system.opendirectoryd.membership") (global-name "com.apple.trustd") (global-name "com.apple.trustd.agent"))
(allow network-outbound (remote ip "localhost:5000"))
(allow network-bind network-inbound (local unix-socket (subpath "/private/var/folders/aa/T/iso-1/copy")))
(allow network-outbound (remote unix-socket (subpath "/private/var/folders/aa/T/iso-1/copy")))
(allow file-read*)
(deny file-read-data file-read-xattr (subpath "/Library/Keychains") (subpath "/Users") (subpath "/Volumes") (subpath "/private/tmp") (subpath "/private/var/tmp") (subpath "/private/var/folders") (subpath "/System/Volumes/Data") (subpath "/Users/someone"))
(allow file-read-data (literal "/private/var/folders/aa/T/iso-1") (literal "/private/var/folders/aa/T") (literal "/private/var/folders/aa") (literal "/private/var/folders") (literal "/private/var") (literal "/private") (literal "/"))
(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy"))
(deny file-write* (literal "/private/var/folders/aa/T/iso-1/copy/.git/commondir") (literal "/private/var/folders/aa/T/iso-1/copy/.git/config") (literal "/private/var/folders/aa/T/iso-1/copy/.git/config.worktree") (subpath "/private/var/folders/aa/T/iso-1/copy/.git/hooks"))
(deny file-write-unlink (literal "/private/var/folders/aa/T/iso-1/copy") (literal "/private/var/folders/aa/T/iso-1/copy/.git"))
(deny file-write-flags)
(deny file-read-data file-read-xattr file-write* (subpath "/Users/someone/project"))
`;

const WITHOUT_FILTER =
  /^\((allow|deny) (network-outbound|file-write\*|file-write-unlink|file-read-data file-read-xattr)\)$/;

const linesOf = (profile: string): string[] => profile.trimEnd().split('\n');

const lineStarting = (profile: string, start: string): string[] =>
  linesOf(profile).filter((line) => line.startsWith(start));

describe('success cases', () => {
  it('writes this profile for an agent, byte for byte', () => {
    // ARRANGE
    const expected = PROFILE_OF_AN_AGENT;
    // ACT
    const actual = sandboxProfile(paths);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('denies everything it does not allow', () => {
    // ARRANGE
    const first = ['(version 1)', '(deny default)'];
    // ACT
    const actual = linesOf(sandboxProfile(paths)).slice(0, 2);
    // ASSERT
    expect(actual).toEqual(first);
  });

  it('closes the personal folders to reading, and opens after them only the copy', () => {
    // ARRANGE
    const opened = [
      '(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy"))',
    ];
    const lines = linesOf(sandboxProfile(paths));
    // ACT
    const denied = lines.findIndex(
      (line) => line.startsWith('(deny file-read-data') && line.includes('(subpath "/Users/someone")'),
    );
    // ASSERT
    expect(denied).toBeGreaterThan(0);
    expect(lines.slice(denied).filter((line) => line.startsWith('(allow file-read-data file-read-xattr'))).toEqual(
      opened,
    );
  });

  it('opens the network to the named loopback ports only', () => {
    // ARRANGE
    const two = { ...paths, loopbackPorts: [5000, 5001] };
    // ACT
    const actual = lineStarting(sandboxProfile(two), '(allow network-outbound (remote ip');
    // ASSERT
    expect(actual).toEqual(['(allow network-outbound (remote ip "localhost:5000") (remote ip "localhost:5001"))']);
  });

  it('opens a system service that the agent needs, beside those of every agent', () => {
    // ARRANGE
    const opened = '(global-name "com.apple.trustd.agent") (global-name "com.apple.SecurityServer"))';
    // ACT
    const actual = sandboxProfile({ ...paths, systemServices: ['com.apple.SecurityServer'] });
    // ASSERT
    expect(lineStarting(actual, '(allow mach-lookup').map((line) => line.endsWith(opened))).toEqual([true]);
  });

  it('has the sources as the last word on files', () => {
    // ARRANGE
    const last = '(deny file-read-data file-read-xattr file-write* (subpath "/Users/someone/project"))';
    // ACT
    const actual = linesOf(sandboxProfile(paths)).at(-1);
    // ASSERT
    expect(actual).toBe(last);
  });
});

describe('failure cases', () => {
  it('opens nothing for writing but the copy and the devices of a shell', () => {
    // ARRANGE
    const copy = '(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy"))';
    // ACT
    const actual = linesOf(sandboxProfile(paths)).filter(
      (line) => line.startsWith('(allow') && line.includes('file-write') && !line.includes('/dev/'),
    );
    // ASSERT
    expect(actual).toEqual([copy]);
  });

  it('lets no agent listen on IP', () => {
    // ARRANGE
    const none: string[] = [];
    // ACT
    const bound = lineStarting(sandboxProfile(paths), '(allow network-bind');
    // ASSERT
    expect(bound.filter((line) => line.includes('local ip'))).toEqual(none);
  });

  it('writes a path with a quote and parentheses as one string, so it adds no rule', () => {
    // ARRANGE
    const home = path('/Users/a") (allow default) ("b\\');
    // ACT
    const actual = sandboxProfile({ ...paths, home });
    // ASSERT
    expect(actual).toContain('(subpath "/Users/a\\") (allow default) (\\"b\\\\")');
    expect(lineStarting(actual, '(allow default)')).toEqual([]);
  });

  it('refuses a path with a line break', () => {
    // ARRANGE
    const home = path('/Users/a\n(allow default)');
    // ACT
    const actual = () => sandboxProfile({ ...paths, home });
    // ASSERT
    expect(actual).toThrow(/control character/);
  });

  it('writes no rule without a filter, which would cover every file or every address', () => {
    // ARRANGE
    const bare = { ...paths, sources: [], loopbackPorts: [] };
    // ACT
    const actual = linesOf(sandboxProfile(bare)).filter((line) => WITHOUT_FILTER.test(line));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names the system services that every agent reaches, and none of the keychain is among them', () => {
    // ARRANGE
    const services = [
      'com.apple.FSEvents',
      'com.apple.SystemConfiguration.DNSConfiguration',
      'com.apple.SystemConfiguration.configd',
      'com.apple.bsd.dirhelper',
      'com.apple.system.notification_center',
      'com.apple.system.opendirectoryd.libinfo',
      'com.apple.system.opendirectoryd.membership',
      'com.apple.trustd',
      'com.apple.trustd.agent',
    ];
    // ACT
    const actual = lineStarting(sandboxProfile(paths), '(allow mach-lookup');
    // ASSERT
    expect(actual).toEqual([`(allow mach-lookup ${services.map((name) => `(global-name "${name}")`).join(' ')})`]);
  });
});
