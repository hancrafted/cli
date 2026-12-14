import { describe, expect, it } from 'vitest';
import { eachArgv } from './each-argv.pure.ts';

describe('success cases', () => {
  describe('eachArgv', () => {
    it('takes the folder and leaves the rest in order', () => {
      // ARRANGE
      const argv = ['check', '--each', 'skills'];
      // ACT
      const split = eachArgv(argv);
      // ASSERT
      expect(split).toEqual({ kind: 'each', folder: 'skills', rest: ['check'] });
    });

    it('finds the flag before the command', () => {
      // ARRANGE
      const argv = ['--each', 'skills', 'frontmatter', 'audit'];
      // ACT
      const split = eachArgv(argv);
      // ASSERT
      expect(split).toEqual({ kind: 'each', folder: 'skills', rest: ['frontmatter', 'audit'] });
    });
  });
});

describe('failure cases', () => {
  describe('eachArgv', () => {
    it.each([
      ['no folder', ['check', '--each']],
      ['a flag for a folder', ['check', '--each', '--root']],
      ['the flag twice', ['check', '--each', 'a', '--each', 'b']],
      ['--root', ['check', '--each', 'skills', '--root', 'x']],
      ['--config', ['check', '--each', 'skills', '--config', 'x.yaml']],
      ['--help', ['--help', '--each', 'skills']],
    ])('refuses %s', (_label, argv) => {
      // ARRANGE
      // ACT
      const split = eachArgv(argv);
      // ASSERT
      expect(split.kind).toBe('refused');
    });
  });
});

describe('edge cases', () => {
  describe('eachArgv', () => {
    it('leaves an argv without the flag whole', () => {
      // ARRANGE
      const argv = ['check', 'docs/a.md', '--root', 'docs'];
      // ACT
      const split = eachArgv(argv);
      // ASSERT
      expect(split).toEqual({ kind: 'whole' });
    });
  });
});
