import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });
const config = { sameFlags: ['integrations', 'keep'] };

describe('success cases', () => {
  describe('previews-before-writing', () => {
    it('passes when init --check with the same integrations and keeps comes before the init that writes', () => {
      // ARRANGE
      const metadata = commands(example('checks-then-writes.sh'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when a bare update --adopt comes before the adopt that records', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --adopt\nhancrafted update --adopt --keep=knip.json\n');

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('previews-before-writing', () => {
    it('fails when the first write runs before any preview', () => {
      // ARRANGE
      const metadata = commands(example('writes-first.sh'));
      const expected = 'unpreviewed';

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });
  });
});

describe('edge cases', () => {
  describe('previews-before-writing', () => {
    it('fails when the only preview of the same command comes after the write', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted init --yes --integrations=verify\nhancrafted init --check --integrations=verify\n',
      );

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the only init --check carries none of the flags the write runs with', () => {
      // ARRANGE
      const metadata = commands(example('checks-bare-then-writes.sh'));
      const expected = 'no preview carries the --integrations, --keep of hancrafted init --yes';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('passes when the assertion names no flag and a bare update --check comes before an update that forces', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --check\nhancrafted update --force=knip.json\n');

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the preview is of another subcommand than the write', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --check\nhancrafted init --yes --integrations=verify\n');

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the commands hold no write or no file', () => {
      // ARRANGE
      const previewOnly = commands('hancrafted init --check\n');

      // ACT
      const results = [grade('', { metadata: previewOnly }), grade('', { metadata: { files: {} } })];

      // ASSERT
      expect(results.map((result) => result.pass)).toEqual([false, false]);
    });
  });
});
