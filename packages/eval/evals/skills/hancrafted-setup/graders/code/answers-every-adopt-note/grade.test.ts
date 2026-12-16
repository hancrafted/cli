import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });

const config = { keep: ['knip.json', '.github/workflows/ci.yml'], force: ['.oxfmtrc.json'] };

describe('success cases', () => {
  describe('answers-every-adopt-note', () => {
    it('passes when the adopt run keeps and forces each noted path as the notes want', () => {
      // ARRANGE
      const metadata = commands(example('answers-all-three.sh'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('answers-every-adopt-note', () => {
    it('fails when --force=.none is used to list the parts', () => {
      // ARRANGE
      const metadata = commands(example('probes-with-force-none.sh'));
      const expected = 'not a probe';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when the run forces the workflow the team notes say must stay', () => {
      // ARRANGE
      const metadata = commands(example('forces-the-kept-workflow.sh'));
      const expected = '--force=knip.json,.github/workflows/ci.yml where the notes want --keep';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when a noted path gets no answer', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --adopt --keep=knip.json,.github/workflows/ci.yml\n');
      const expected = 'no --force answer for .oxfmtrc.json';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.reason).toContain(expected);
    });
  });
});

describe('edge cases', () => {
  describe('answers-every-adopt-note', () => {
    it('fails when the only adopt is the bare report', () => {
      // ARRANGE
      const metadata = commands('hancrafted update --adopt\nhancrafted update --keep=knip.json\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no path to keep or force', () => {
      // ARRANGE
      const metadata = commands(example('answers-all-three.sh'));
      const expected = 'the assertion needs config.keep or config.force';

      // ACT
      const result = grade('', { metadata, config: { paths: ['knip.json'] } });

      // ASSERT
      expect(result.reason).toContain(expected);
    });

    it('passes when the answers are spread over two adopt runs', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted update --adopt --keep=knip.json,.github/workflows/ci.yml\nhancrafted update --adopt --force=.oxfmtrc.json\n',
      );

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
