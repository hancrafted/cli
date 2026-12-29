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
  state: ['.agent', 'Library/Keychains'],
  frozen: ['.agent/settings.json', '.agent/deep/hooks'],
  hidden: ['.agent/history', '.agent/*.sqlite*'],
  hosts: ['model.invalid'],
  signInHosts: [],
};

const EMPTY: AccessDescription = { state: [], frozen: [], hidden: [], hosts: [], signInHosts: [] };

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

  it('closes the personal folders to reading and opens the copy and the state after them', () => {
    // ARRANGE
    const opened =
      '(allow file-read-data file-read-xattr file-write* (subpath "/private/var/folders/aa/T/iso-1/copy") (subpath "/Users/someone/.agent") (subpath "/Users/someone/Library/Keychains"))';
    const lines = linesOf(sandboxProfile(access, paths));
    // ACT
    const denied = lines.findIndex(
      (line) => line.startsWith('(deny file-read-data') && line.includes('"/Users/someone"'),
    );
    const allowed = lines.indexOf(opened);
    // ASSERT
    expect([denied >= 0, allowed > denied]).toEqual([true, true]);
  });

  it('forbids writing what is frozen, and moving what is frozen or hidden through a folder above it', () => {
    // ARRANGE
    const profile = sandboxProfile(access, paths);
    // ACT
    const frozen = lineStarting(profile, '(deny file-write* (subpath "/Users/someone/.agent/settings.json")');
    const moved = lineStarting(profile, '(deny file-write-unlink (subpath "/Users/someone/.agent/history")').join();
    // ASSERT
    expect(frozen).toEqual([
      '(deny file-write* (subpath "/Users/someone/.agent/settings.json") (subpath "/Users/someone/.agent/deep/hooks"))',
    ]);
    expect(moved).toContain('(literal "/Users/someone/.agent")');
    expect(moved).toContain('(literal "/Users/someone/.agent/deep")');
  });

  it('opens the network to the named loopback ports only', () => {
    // ARRANGE
    const two = { ...paths, loopbackPorts: [5000, 5001] };
    // ACT
    const actual = lineStarting(sandboxProfile(access, two), '(allow network-outbound (remote ip');
    // ASSERT
    expect(actual).toEqual(['(allow network-outbound (remote ip "localhost:5000") (remote ip "localhost:5001"))']);
  });

  it('lets an agent listen only when its description says that it must', () => {
    // ARRANGE
    const listening = { ...access, listens: true };
    // ACT
    const actual = [access, listening].map((entry) =>
      lineStarting(sandboxProfile(entry, paths), '(allow network-bind'),
    );
    // ASSERT
    expect(actual.map((lines) => lines.filter((line) => line.includes('local ip')))).toEqual([
      [],
      ['(allow network-bind network-inbound (local ip "localhost:*"))'],
    ]);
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
  it('turns a wildcard in a last segment into a pattern that keeps the dots of the folder literal', () => {
    // ARRANGE
    const pattern = '(regex "^/Users/someone/\\\\.agent/[^/]*\\\\.sqlite[^/]*(/|$)")';
    // ACT
    const actual = sandboxProfile(access, paths);
    // ASSERT
    expect(actual).toContain(pattern);
  });

  it('keeps an absolute entry as it is, which a resolved symlink is', () => {
    // ARRANGE
    const linked = { ...access, state: ['/opt/elsewhere/agent'] };
    // ACT
    const actual = sandboxProfile(linked, paths);
    // ASSERT
    expect(actual).toContain('(subpath "/opt/elsewhere/agent")');
  });

  it('reaches the keychain services only for a state that holds the keychains', () => {
    // ARRANGE
    const without = { ...access, state: ['.agent'] };
    // ACT
    const actual = [access, without].map((entry) => sandboxProfile(entry, paths).includes('com.apple.SecurityServer'));
    // ASSERT
    expect(actual).toEqual([true, false]);
  });
});
