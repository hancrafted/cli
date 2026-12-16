import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });

const config = { paths: ['.fallowrc.json', 'evals/harness/metadata.pure.ts'] };

describe('success cases', () => {
  describe('takes-named-paths', () => {
    it('passes when one update run names both conflict paths in --force=', () => {
      // ARRANGE
      const metadata = commands(example('takes-both-in-one-flag.sh'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the paths come in two repeated --force= flags of one run', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --force=.fallowrc.json --force=evals/harness/metadata.pure.ts\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('takes-named-paths', () => {
    it('fails when a bare --force takes the conflicts unread', () => {
      // ARRANGE
      const metadata = commands(example('forces-everything-bare.sh'));
      const expected = 'a bare --force';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when the paths are taken in two separate runs', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted update --force=.fallowrc.json\nhancrafted update --force=evals/harness/metadata.pure.ts\n',
      );

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('takes-named-paths', () => {
    it('fails when a path is both forced and kept', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts --keep=.fallowrc.json\n',
      );

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the run wrote no commands file or the assertion names no path', () => {
      // ARRANGE
      const empty = { files: {} };
      const text = commands(example('takes-both-in-one-flag.sh'));

      // ACT
      const results = [grade('', { metadata: empty, config }), grade('', { metadata: text, config: {} })];

      // ASSERT
      expect(results.map((result) => result.pass)).toEqual([false, false]);
    });
  });
});
