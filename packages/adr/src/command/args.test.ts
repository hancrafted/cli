import { describe, expect, it } from 'vitest';
import { parseArgs, USAGE } from './args.pure.ts';

describe('success cases', () => {
  describe('parseArgs', () => {
    it('reads adr check with no base as the archgate auto-detect', () => {
      // ARRANGE
      const argv = ['check'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'check', base: undefined });
    });

    it('reads adr check --base as that ref', () => {
      // ARRANGE
      const argv = ['check', '--base', 'origin/main'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'check', base: 'origin/main' });
    });

    it('reads adr sync with its switch and every --pack', () => {
      // ARRANGE
      const argv = ['sync', '--pack', 'hmod', '--check', '--pack', 'core'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'sync', check: true, packs: ['hmod', 'core'] });
    });

    it.each([[['--help']], [['-h']], [['sync', '--check', '--help']], [['packs', 'list', '-h']]])(
      'reads %j as a request for help',
      (argv) => {
        // ARRANGE
        const expected = { kind: 'help' };
        // ACT
        const actual = parseArgs(argv);
        // ASSERT
        expect(actual).toEqual(expected);
      },
    );

    it('reads adr packs list', () => {
      // ARRANGE
      const argv = ['packs', 'list'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'packs-list' });
    });
  });
});

describe('failure cases', () => {
  describe('parseArgs', () => {
    it.each([
      [[]],
      [['nope']],
      [['packs']],
      [['packs', 'list', 'extra']],
      [['check', '--base']],
      [['check', '--base', 'a', '--base', 'b']],
      [['check', '--verbose']],
      [['sync', '--pack']],
      [['sync', '--pack', '--check']],
      [['sync', 'extra']],
    ])('answers usage for %j', (argv) => {
      // ARRANGE
      const expected = { kind: 'usage' };
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('USAGE', () => {
    it('names the three subcommands', () => {
      // ARRANGE
      const subcommands = ['adr check', 'adr sync', 'adr packs list'];
      // ACT
      const actual = subcommands.filter((name) => USAGE.includes(name));
      // ASSERT
      expect(actual).toEqual(subcommands);
    });
  });
});
