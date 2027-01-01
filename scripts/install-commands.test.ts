import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { installFor, latestScripts, RELEASES, versionScripts } from './install-commands.ts';

const README_LINES = readFileSync('README.md', 'utf8').split('\n');

describe('success cases', () => {
  describe('the README', () => {
    it.each(['darwin', 'linux', 'win32'])(
      'gives the latest and the asset that the smoke installs on %s',
      (platform) => {
        // ARRANGE
        const { line, asset } = installFor(platform);
        // ACT
        const latest = line(latestScripts(RELEASES));
        // ASSERT
        expect(README_LINES).toContain(latest);
        expect(README_LINES.join('\n')).toContain(`\`${asset}\``);
      },
    );

    it.each([
      ['darwin', '0.3.3'],
      ['win32', '<version>'],
    ])('gives the pinned line that the smoke runs on %s', (platform, version) => {
      // ARRANGE
      const { line } = installFor(platform);
      // ACT
      const pinned = line(latestScripts(RELEASES), version);
      // ASSERT
      expect(README_LINES).toContain(pinned);
    });
  });
});

describe('failure cases', () => {
  it('names a platform that has no release build', () => {
    // ARRANGE
    const platform = 'freebsd';
    // ACT
    const lookup = () => installFor(platform);
    // ASSERT
    expect(lookup).toThrow(platform);
  });
});

describe('edge cases', () => {
  it('takes the scripts of one version from the folder of its tag', () => {
    // ARRANGE
    const expected = 'https://github.com/hancrafted/cli/releases/download/v1.2.3-rc.1';
    // ACT
    const folder = versionScripts(RELEASES, '1.2.3-rc.1');
    // ASSERT
    expect(folder).toBe(expected);
  });
});
