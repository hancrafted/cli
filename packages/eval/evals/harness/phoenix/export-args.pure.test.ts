import { describe, expect, it } from 'vitest';
import { parseExportArgs } from './export-args.pure.ts';

describe('parseExportArgs', () => {
  describe('success cases', () => {
    it('takes the skill and defaults to the latest run', () => {
      expect(parseExportArgs(['refine'])).toEqual({ skill: 'refine', run: undefined });
    });

    it('takes a run id as the second argument', () => {
      expect(parseExportArgs(['refine', 'a1b2c3d4'])).toEqual({ skill: 'refine', run: 'a1b2c3d4' });
    });

    it('takes a run folder name and keeps only its run id', () => {
      expect(parseExportArgs(['refine', '2026-12-09T23-37-15Z-a1b2c3d4'])).toEqual({
        skill: 'refine',
        run: 'a1b2c3d4',
      });
    });
  });

  describe('failure cases', () => {
    it.each([[[]], [['../x']], [['refine', 'a', 'b']], [['refine', '../../etc']]])(
      'refuses %j with the usage',
      (argv) => {
        // ACT
        const parse = () => parseExportArgs(argv);

        // ASSERT
        expect(parse).toThrow(/usage: npm run evals:export/);
      },
    );
  });
});
