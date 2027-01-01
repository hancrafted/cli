import { describe, expect, it } from 'vitest';

import { parseUpdateArgs } from './args.pure.ts';

describe('success cases', () => {
  describe('parseUpdateArgs', () => {
    it('reads no flags as a plain update', () => {
      // ARRANGE
      const argv: string[] = [];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toEqual({ kind: 'update', check: false, adopt: false, force: { kind: 'off' }, keep: [] });
    });

    it('reads --check, a bare --force and --keep lists', () => {
      // ARRANGE
      const argv = ['--force', '--keep=a.json,./b/c.md', '--keep=d/'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toEqual({
        kind: 'update',
        check: false,
        adopt: false,
        force: { kind: 'all' },
        keep: ['a.json', 'b/c.md', 'd'],
      });
    });

    it('reads --force=<paths> as the named paths', () => {
      // ARRANGE
      const argv = ['--force=a.json,b.json'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toMatchObject({ force: { kind: 'named', paths: ['a.json', 'b.json'] } });
    });

    it('adds the paths of every repeated --force=<paths> flag, as the comma form does', () => {
      // ARRANGE
      const argv = ['--force=a.json', '--force=b/c.ts,d.json'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toMatchObject({ force: { kind: 'named', paths: ['a.json', 'b/c.ts', 'd.json'] } });
    });

    it('reads --adopt beside --keep and --force', () => {
      // ARRANGE
      const argv = ['--adopt', '--keep=a.json', '--force=b.json'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toEqual({
        kind: 'update',
        check: false,
        adopt: true,
        force: { kind: 'named', paths: ['b.json'] },
        keep: ['a.json'],
      });
    });

    it('reads --help anywhere', () => {
      // ARRANGE
      const argv = ['--check', '-h'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toEqual({ kind: 'help' });
    });
  });
});

describe('failure cases', () => {
  describe('parseUpdateArgs', () => {
    it.each([['--nope'], ['--keep'], ['--force='], ['--keep=../x'], ['--keep=/abs'], ['positional']])(
      'refuses %s',
      (arg) => {
        // ARRANGE
        const argv = [arg];
        // ACT
        const args = parseUpdateArgs(argv);
        // ASSERT
        expect(args.kind).toBe('usage');
      },
    );
  });
});

describe('edge cases', () => {
  describe('parseUpdateArgs', () => {
    it('refuses --check beside --force or --keep because --check writes nothing', () => {
      // ARRANGE
      const forced = ['--check', '--force'];
      const kept = ['--keep=a.json', '--check'];
      // ACT
      const results = [parseUpdateArgs(forced), parseUpdateArgs(kept)];
      // ASSERT
      expect(results.map(({ kind }) => kind)).toEqual(['usage', 'usage']);
    });

    it.each([[['--adopt', '--check']], [['--adopt', '--check', '--force']], [['--adopt', '--check', '--keep=a.json']]])(
      'refuses %j, naming --check beside --adopt as the problem',
      (argv) => {
        // ARRANGE
        const refusal = {
          kind: 'usage',
          message:
            '--adopt takes no --check: a bare --adopt already writes nothing, and --keep or --force make it a write run',
        };
        // ACT
        const args = parseUpdateArgs(argv);
        // ASSERT
        expect(args).toEqual(refusal);
      },
    );

    it('refuses a path named by both --keep and --force, since one keeps it and the other takes it back', () => {
      // ARRANGE
      const argv = ['--keep=a.json,b.json', '--force=b.json'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args).toEqual({ kind: 'usage', message: '--keep and --force both name b.json' });
    });

    it.each([[['--force', '--force=a.json']], [['--force=a.json', '--force']]])(
      'refuses %j, since a bare --force and --force=<path> reach different refusals and neither may drop the other',
      (argv) => {
        // ARRANGE
        const refusal = { kind: 'usage', message: 'a bare --force and --force=<path> cannot be given together' };
        // ACT
        const args = parseUpdateArgs(argv);
        // ASSERT
        expect(args).toEqual(refusal);
      },
    );

    it('takes --keep beside a bare --force, which never takes a kept path back', () => {
      // ARRANGE
      const argv = ['--keep=a.json', '--force'];
      // ACT
      const args = parseUpdateArgs(argv);
      // ASSERT
      expect(args.kind).toBe('update');
    });
  });
});
