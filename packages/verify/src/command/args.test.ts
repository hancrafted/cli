import { describe, expect, it } from 'vitest';
import { parseArgs, USAGE } from './args.pure.ts';

describe('success cases', () => {
  describe('parseArgs', () => {
    it('reads a plan name and its dry-run flag', () => {
      // ARRANGE
      const argv = ['push', '--dry-run'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'plan', name: 'push', dryRun: true });
    });

    it('reads --status as a request for the pool snapshot', () => {
      // ARRANGE
      const argv = ['--status'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'status' });
    });

    it('reads mutation with and without the gate flag', () => {
      // ARRANGE
      const argvs = [['mutation'], ['mutation', '--gate']];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual([
        { kind: 'mutation', gate: false },
        { kind: 'mutation', gate: true },
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('parseArgs', () => {
    it('answers usage for no plan, an unknown plan, a stray mutation flag and a flag beside --status', () => {
      // ARRANGE
      const argvs = [[], ['deploy'], ['mutation', '--all'], ['--status', '--dry-run']];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual([{ kind: 'usage' }, { kind: 'usage' }, { kind: 'usage' }, { kind: 'usage' }]);
    });
  });
});

describe('edge cases', () => {
  describe('USAGE', () => {
    it('names every plan and mutation', () => {
      // ARRANGE
      const expected = 'usage: hancrafted verify <quick|commit|verify|push|static|unit|nightly|build|mutation>';
      // ACT
      const actual = USAGE;
      // ASSERT
      expect(actual.startsWith(expected)).toBe(true);
    });
  });
});
