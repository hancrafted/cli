import { describe, expect, it } from 'vitest';

import { longWorkingDirectory } from './working-directory.pure.ts';

const SHORT = String.raw`C:\Users\RUNNER~1\AppData\project`;

const LONG = String.raw`C:\Users\runneradmin\AppData\project`;

const expandTo = (path: string) => () => path;

describe('success cases', () => {
  it('expands a Windows short name, so it matches the path git reports', () => {
    // ARRANGE
    const windows = { platform: 'win32', expand: expandTo(LONG) };
    // ACT
    const directory = longWorkingDirectory(SHORT, windows);
    // ASSERT
    expect(directory).toBe(LONG);
  });
});

describe('failure cases', () => {
  it('keeps a mapped drive that expands to a network share, which cmd.exe cannot work in', () => {
    // ARRANGE
    const mapped = String.raw`Z:\PROJEC~1`;
    const windows = { platform: 'win32', expand: expandTo(String.raw`\\server\share\project one`) };
    // ACT
    const directory = longWorkingDirectory(mapped, windows);
    // ASSERT
    expect(directory).toBe(mapped);
  });
});

describe('edge cases', () => {
  it.each([
    ['a Windows path without a short name', 'win32', String.raw`C:\work\project`],
    ['a POSIX folder whose name looks like a short name', 'darwin', '/work/backup~1'],
  ])('leaves %s as it is', (_name, platform, current) => {
    // ARRANGE
    const untouched = { platform, expand: expandTo('expanded') };
    // ACT
    const directory = longWorkingDirectory(current, untouched);
    // ASSERT
    expect(directory).toBe(current);
  });
});
