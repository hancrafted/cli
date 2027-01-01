import { describe, expect, it } from 'vitest';

import { parseExportArgs } from './export-args.pure.ts';

describe('success cases', () => {
  it('takes the skill and defaults to the latest run', () => {
    // ARRANGE
    const expected = { skill: 'refine', run: undefined };

    // ACT
    const parsed = parseExportArgs(['refine']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes a run id as the second argument', () => {
    // ARRANGE
    const expected = { skill: 'refine', run: 'a1b2c3d4' };

    // ACT
    const parsed = parseExportArgs(['refine', 'a1b2c3d4']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([[[]], [['../x']], [['refine', 'a', 'b']], [['refine', '../../etc']]])(
    'refuses %j with the usage',
    (argv) => {
      // ARRANGE
      const usage = /usage: hancrafted evals export/;

      // ACT
      const parse = () => parseExportArgs(argv);

      // ASSERT
      expect(parse).toThrow(usage);
    },
  );
});

describe('edge cases', () => {
  it('takes a run folder name and keeps only its run id', () => {
    // ARRANGE
    const expected = { skill: 'refine', run: 'a1b2c3d4' };

    // ACT
    const parsed = parseExportArgs(['refine', '2026-12-09T23-37-15Z-a1b2c3d4']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });
});
