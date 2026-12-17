import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const changedConfig = (text: string) => ({ files: { 'harness.config.json': text } });
const config = { script: 'build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

describe('success cases', () => {
  describe('sets-ci-binary', () => {
    it('passes when ciBinary runs the build script and names the binary it writes', () => {
      // ARRANGE
      const metadata = changedConfig(example('builds-from-the-commit.json'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('sets-ci-binary', () => {
    it('fails when the changed config still has no ciBinary', () => {
      // ARRANGE
      const metadata = changedConfig(example('downloads-the-release.json'));
      const expected = 'no ciBinary';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when ciBinary names another path than the script writes', () => {
      // ARRANGE
      const metadata = changedConfig(
        JSON.stringify({ ciBinary: { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted' } }),
      );

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('sets-ci-binary', () => {
    it('fails when the command spans two lines or the config does not parse', () => {
      // ARRANGE
      const twoLines = changedConfig(
        JSON.stringify({ ciBinary: { command: 'npm ci\nnpm run build:bin:linux-x64', path: config.path } }),
      );
      const broken = changedConfig('{ "ciBinary": ');

      // ACT
      const results = [grade('', { metadata: twoLines, config }), grade('', { metadata: broken, config })];

      // ASSERT
      expect(results.map((result) => result.pass)).toEqual([false, false]);
    });

    it('fails when the run left harness.config.json unchanged', () => {
      // ARRANGE
      const metadata = { files: {} };

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
