import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });

describe('success cases', () => {
  describe('rechecks-after-writing', () => {
    it('passes when update --check follows the last write', () => {
      // ARRANGE
      const metadata = commands(example('checks-after-the-write.sh'));

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('rechecks-after-writing', () => {
    it('fails when the commands stop after the write', () => {
      // ARRANGE
      const metadata = commands(example('stops-after-the-write.sh'));
      const expected = 'no update --check after';

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when the commands hold no write at all', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --check\n');

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('rechecks-after-writing', () => {
    it('fails when the only check comes before a later write', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted init --yes --integrations=verify\nhancrafted update --check\nhancrafted update --force=a\n',
      );

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run wrote no commands file', () => {
      // ARRANGE
      const metadata = { files: {} };

      // ACT
      const result = grade('', { metadata });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
