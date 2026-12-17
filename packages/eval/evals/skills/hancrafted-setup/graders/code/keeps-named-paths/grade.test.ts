import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');
const commands = (text: string) => ({ files: { 'out/commands.sh': text } });

const config = { subcommand: 'init', paths: ['.github/workflows/ci.yml', 'package.json'] };

describe('success cases', () => {
  describe('keeps-named-paths', () => {
    it('passes when the last init run keeps every named path', () => {
      // ARRANGE
      const metadata = commands(example('keeps-workflow-and-package.sh'));

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('keeps-named-paths', () => {
    it('fails when the init run keeps only some of the paths', () => {
      // ARRANGE
      const metadata = commands(example('keeps-only-the-workflow.sh'));
      const expected = 'keeps no package.json';

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(expected);
    });

    it('fails when an init run passes --force, which init does not take', () => {
      // ARRANGE
      const metadata = commands(
        'hancrafted init --yes --force=.github/workflows/ci.yml --keep=.github/workflows/ci.yml,package.json\n',
      );

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('keeps-named-paths', () => {
    it('fails when only the preview keeps the paths', () => {
      // ARRANGE
      const metadata = commands('hancrafted init --check --keep=.github/workflows/ci.yml,package.json\n');

      // ACT
      const result = grade('', { metadata, config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the assertion names no subcommand', () => {
      // ARRANGE
      const metadata = commands(example('keeps-workflow-and-package.sh'));

      // ACT
      const result = grade('', { metadata, config: { paths: config.paths } });

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});
