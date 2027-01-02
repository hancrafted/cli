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
      expect(actual).toEqual({ kind: 'plan', name: 'push', dryRun: true, hook: null });
    });

    it('reads --from-hook as a git hook calling the push or the commit plan', () => {
      // ARRANGE
      const argvs = [
        ['push', '--from-hook'],
        ['push', '--from-hook', '--dry-run'],
        ['commit', '--from-hook'],
      ];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual([
        { kind: 'plan', name: 'push', dryRun: false, hook: 'pre-push' },
        { kind: 'plan', name: 'push', dryRun: true, hook: 'pre-push' },
        { kind: 'plan', name: 'commit', dryRun: false, hook: 'pre-commit' },
      ]);
    });

    it('reads --help and -h as a request for the usage, wherever they stand', () => {
      // ARRANGE
      const argvs = [['--help'], ['-h'], ['push', '--help'], ['mutation', '-h'], ['--dry-run', '--help']];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual(argvs.map(() => ({ kind: 'help' })));
    });

    it('reads --skippable beside a plan as a question about that plan', () => {
      // ARRANGE
      const argv = ['unit', '--skippable'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'skippable', name: 'unit' });
    });

    it('reads --status as a request for the pool snapshot', () => {
      // ARRANGE
      const argv = ['--status'];
      // ACT
      const actual = parseArgs(argv);
      // ASSERT
      expect(actual).toEqual({ kind: 'status' });
    });

    it('runs the all plan when no plan is named, with or without flags', () => {
      // ARRANGE
      const argvs = [[], ['--dry-run'], ['all', '--dry-run']];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual([
        { kind: 'plan', name: 'all', dryRun: false, hook: null },
        { kind: 'plan', name: 'all', dryRun: true, hook: null },
        { kind: 'plan', name: 'all', dryRun: true, hook: null },
      ]);
    });

    it('reads --status beside a plan name', () => {
      // ARRANGE
      const argv = ['push', '--status'];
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
    it('answers usage for an unknown plan, the retired verify plan, two plans, a stray mutation flag and a flag beside --status or --skippable', () => {
      // ARRANGE
      const argvs = [
        ['deploy'],
        ['verify'],
        ['all', 'push'],
        ['mutation', '--all'],
        ['--status', '--dry-run'],
        ['unit', '--skippable', '--dry-run'],
      ];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual(argvs.map(() => ({ kind: 'usage' })));
    });

    it('answers usage for --from-hook on any plan but push and commit', () => {
      // ARRANGE
      const argvs = [['all', '--from-hook'], ['--from-hook'], ['quick', '--from-hook'], ['mutation', '--from-hook']];
      // ACT
      const actual = argvs.map((argv) => parseArgs(argv));
      // ASSERT
      expect(actual).toEqual(argvs.map(() => ({ kind: 'usage' })));
    });
  });
});

describe('edge cases', () => {
  describe('USAGE', () => {
    it('names every plan and mutation', () => {
      // ARRANGE
      const expected =
        'usage: hancrafted verify [quick|commit|all|push|static|unit|slow|nightly|build|acceptance|mutation]';
      // ACT
      const actual = USAGE;
      // ASSERT
      expect(actual.startsWith(expected)).toBe(true);
    });
  });
});
