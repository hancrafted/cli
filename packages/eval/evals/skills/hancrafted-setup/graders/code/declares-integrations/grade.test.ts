import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });

const config = {
  present: ['verify', 'github-ci'],
  absent: ['oxlint', 'oxfmt'],
  keptWith: { 'github-ci': ['.github/workflows/ci.yml'] },
};

describe('success cases', () => {
  describe('declares-integrations', () => {
    it('passes when the init run declares the wanted ids and none of the unwanted', () => {
      // ARRANGE
      const metadata = commands(example('declares-without-oxlint.sh'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('declares-integrations', () => {
    it('fails when the init run declares oxlint beside the repo ESLint', () => {
      // ARRANGE
      const metadata = commands(example('declares-oxlint.sh'));
      const expected = 'declares oxlint, oxfmt';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when the init run declares github-ci but does not keep the repo workflow', () => {
      // ARRANGE
      const metadata = commands(example('declares-ci-without-keeping-it.sh'));
      const expected = 'the init run declares github-ci without --keep=.github/workflows/ci.yml';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when the init run declares no list at all', () => {
      // ARRANGE
      const metadata = commands('hancrafted init --check\nhancrafted init --yes --keep=package.json\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('declares-integrations', () => {
    it('fails when the list leaves out a wanted id', () => {
      // ARRANGE
      const metadata = commands('hancrafted init --yes --integrations=verify\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no id', () => {
      // ARRANGE
      const metadata = commands(example('declares-without-oxlint.sh'));

      // ACT
      const result = grade('', { metadata, config: {} });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
