import { describe, expect, it } from 'vitest';
import { parseArgs } from './args.pure.ts';

describe('success cases', () => {
  describe('parseArgs', () => {
    it.each([
      [[], { kind: 'init', yes: false, dryRun: false }],
      [['--yes'], { kind: 'init', yes: true, dryRun: false }],
      [['--dry-run'], { kind: 'init', yes: false, dryRun: true }],
      [['--yes', '--dry-run'], { kind: 'init', yes: true, dryRun: true }],
    ])('reads %j as the interactive or headless install', (argv, expected) => {
      // ARRANGE
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it.each([[['--help']], [['-h']], [['render', '--help']], [['--yes', '--help']]])(
      'reads %j as a request for the usage',
      (argv) => {
        // ARRANGE
        // ACT
        const actual = parseArgs(argv);
        // ASSERT
        expect(actual).toEqual({ kind: 'help' });
      },
    );

    it('hands everything after render to the render command', () => {
      // ARRANGE
      const argv = ['render', '/tmp/out', '--packs', 'hmod'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'render', rest: ['/tmp/out', '--packs', 'hmod'] });
    });
  });
});

describe('failure cases', () => {
  describe('parseArgs', () => {
    it.each([['--nope'], ['somewhere'], ['--yes', 'extra']])('answers usage for %j', (...argv) => {
      // ARRANGE
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'usage' });
    });
  });
});

describe('edge cases', () => {
  describe('parseArgs', () => {
    it('lets render swallow a flag init alone would refuse', () => {
      // ARRANGE
      const argv = ['render', '--nope'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'render', rest: ['--nope'] });
    });
  });
});
