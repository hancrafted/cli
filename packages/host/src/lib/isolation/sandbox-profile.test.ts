import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { AccessDescription, ProfilePaths } from './isolation.types.ts';
import { sandboxProfile } from './sandbox-profile.pure.ts';

const path = (text: string) => text as AbsolutePath;

const paths: ProfilePaths = {
  home: path('/Users/someone'),
  root: path('/private/var/folders/aa/T/iso-1/copy'),
  sources: [path('/Users/someone/project')],
  loopbackPorts: [5000],
};

const access: AccessDescription = {
  reads: ['.agent/opened.json', 'Library/Keychains/login.keychain-db'],
  hosts: ['model.invalid'],
  signInHosts: [],
};

const EMPTY: AccessDescription = { reads: [], hosts: [], signInHosts: [] };

const WITHOUT_FILTER =
  /^\((allow|deny) (network-outbound|file-write\*|file-write-unlink|file-read-data file-read-xattr)\)$/;

const linesOf = (profile: string): string[] => profile.trimEnd().split('\n');

const lineStarting = (profile: string, start: string): string[] =>
  linesOf(profile).filter((line) => line.startsWith(start));

describe('success cases', () => {
  it('denies everything it does not allow', () => {
    // ARRANGE
    const first = ['(version 1)', '(deny default)'];
    // ACT
    const actual = linesOf(sandboxProfile(access, paths)).slice(0, 2);
    // ASSERT
    expect(actual).toEqual(first);
  });

  it('closes the personal folders to reading, and opens after them the copy and what the description names', () => {
    // ARRANGE
    const opened = [
      '(allow file-read-data file-read-xattr (subpath "/Users/someone/.agent/opened.json") (subpath "/Users/someone/Library/Keychains/login.keychain-db"))',
      '(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy"))',
    ];
    const lines = linesOf(sandboxProfile(access, paths));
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
    const actual = lineStarting(sandboxProfile(access, two), '(allow network-outbound (remote ip');
    // ASSERT
    expect(actual).toEqual(['(allow network-outbound (remote ip "localhost:5000") (remote ip "localhost:5001"))']);
  });

  it('has the sources as the last word on files', () => {
    // ARRANGE
    const last = '(deny file-read-data file-read-xattr file-write* (subpath "/Users/someone/project"))';
    // ACT
    const actual = linesOf(sandboxProfile(access, paths)).at(-1);
    // ASSERT
    expect(actual).toBe(last);
  });
});

describe('failure cases', () => {
  it('opens nothing for writing but the copy and the devices of a shell', () => {
    // ARRANGE
    const copy = '(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy"))';
    // ACT
    const actual = linesOf(sandboxProfile(access, paths)).filter(
      (line) => line.startsWith('(allow') && line.includes('file-write') && !line.includes('/dev/'),
    );
    // ASSERT
    expect(actual).toEqual([copy]);
  });

  it('lets no agent listen on IP', () => {
    // ARRANGE
    const none: string[] = [];
    // ACT
    const bound = lineStarting(sandboxProfile(access, paths), '(allow network-bind');
    // ASSERT
    expect(bound.filter((line) => line.includes('local ip'))).toEqual(none);
  });

  it('writes a path with a quote and parentheses as one string, so it adds no rule', () => {
    // ARRANGE
    const home = path('/Users/a") (allow default) ("b\\');
    // ACT
    const actual = sandboxProfile(access, { ...paths, home });
    // ASSERT
    expect(actual).toContain('(subpath "/Users/a\\") (allow default) (\\"b\\\\")');
    expect(lineStarting(actual, '(allow default)')).toEqual([]);
  });

  it('refuses a path with a line break', () => {
    // ARRANGE
    const home = path('/Users/a\n(allow default)');
    // ACT
    const actual = () => sandboxProfile(access, { ...paths, home });
    // ASSERT
    expect(actual).toThrow(/control character/);
  });

  it('writes no rule without a filter, which would cover every file or every address', () => {
    // ARRANGE
    const bare = { ...paths, sources: [], loopbackPorts: [] };
    // ACT
    const actual = linesOf(sandboxProfile(EMPTY, bare)).filter((line) => WITHOUT_FILTER.test(line));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('keeps an absolute entry as it is, which a resolved symlink is', () => {
    // ARRANGE
    const linked = { ...access, reads: ['/opt/elsewhere/agent'] };
    // ACT
    const actual = sandboxProfile(linked, paths);
    // ASSERT
    expect(actual).toContain('(subpath "/opt/elsewhere/agent")');
  });

  it('reaches the keychain service only for a description that opens a keychain', () => {
    // ARRANGE
    const without = { ...access, reads: ['.agent'] };
    // ACT
    const actual = [access, without].map((entry) => sandboxProfile(entry, paths).includes('com.apple.SecurityServer'));
    // ASSERT
    expect(actual).toEqual([true, false]);
  });
});
