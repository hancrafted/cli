import { describe, expect, it } from 'vitest';

import { parseArgs } from './args.pure.ts';

describe('success cases', () => {
  describe('parseArgs', () => {
    it.each([
      [[], { kind: 'init', yes: false, dryRun: false, check: false, keep: [] }],
      [['--yes'], { kind: 'init', yes: true, dryRun: false, check: false, keep: [] }],
      [['--dry-run'], { kind: 'init', yes: false, dryRun: true, check: false, keep: [] }],
      [['--yes', '--dry-run'], { kind: 'init', yes: true, dryRun: true, check: false, keep: [] }],
      [['--check'], { kind: 'init', yes: false, dryRun: false, check: true, keep: [] }],
      [
        ['--yes', '--keep=knip.json,./.oxlintrc.json', '--keep=docs/'],
        { kind: 'init', yes: true, dryRun: false, check: false, keep: ['knip.json', '.oxlintrc.json', 'docs'] },
      ],
      [
        ['--integrations=knip,oxlint', '--check'],
        { kind: 'init', yes: false, dryRun: false, check: true, keep: [], integrations: ['knip', 'oxlint'] },
      ],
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
    it.each([
      ['--nope'],
      ['somewhere'],
      ['--yes', 'extra'],
      ['--integrations=nope'],
      ['--keep=../outside'],
      ['--check', '--dry-run'],
    ])('answers usage for %j', (...argv) => {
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
