import { resolve } from 'node:path';
import { createVitest } from 'vitest/node';
import { afterEach, describe, expect, it } from 'vitest';

const SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';
const repository = resolve(import.meta.dirname, '..');
const original = process.env[SCALE_VARIABLE];

async function timeoutsOf(config: string, scale: string | undefined): Promise<number[][]> {
  if (scale === undefined) delete process.env[SCALE_VARIABLE];
  else process.env[SCALE_VARIABLE] = scale;
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    return vitest.projects
      .filter((project) => ['kernel', 'markdown'].includes(project.name))
      .map((project) => [project.config.testTimeout, project.config.hookTimeout]);
  } finally {
    await vitest.close();
  }
}

afterEach(() => {
  if (original === undefined) delete process.env[SCALE_VARIABLE];
  else process.env[SCALE_VARIABLE] = original;
});

describe('success cases', () => {
  describe('the vitest configs of this repository', () => {
    it('stretch the test and hook timeouts of the fast lane by the timeout scale verify hands them', async () => {
      // ARRANGE
      const scale = '3';
      // ACT
      const actual = await timeoutsOf('vitest.config.ts', scale);
      // ASSERT
      expect(actual).toEqual([
        [90_000, 30_000],
        [90_000, 30_000],
      ]);
    });

    it('stretch the test and hook timeouts of the slow lane by the timeout scale verify hands them', async () => {
      // ARRANGE
      const scale = '3';
      // ACT
      const actual = await timeoutsOf('vitest.slow.config.ts', scale);
      // ASSERT
      expect(actual).toEqual([
        [360_000, 30_000],
        [360_000, 30_000],
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('the vitest configs of this repository', () => {
    it('keep their own timeouts for a scale that is junk or below 1', async () => {
      // ARRANGE
      const scales = ['abc', '0.2', '-4'];
      // ACT
      const actual = await Promise.all(scales.map((scale) => timeoutsOf('vitest.config.ts', scale)));
      // ASSERT
      expect(actual).toEqual(
        scales.map(() => [
          [30_000, 10_000],
          [30_000, 10_000],
        ]),
      );
    });
  });
});

describe('edge cases', () => {
  describe('the vitest configs of this repository', () => {
    it('keep their own timeouts when no scale is given', async () => {
      // ARRANGE
      const scale = undefined;
      // ACT
      const actual = [await timeoutsOf('vitest.config.ts', scale), await timeoutsOf('vitest.slow.config.ts', scale)];
      // ASSERT
      expect(actual).toEqual([
        [
          [30_000, 10_000],
          [30_000, 10_000],
        ],
        [
          [120_000, 10_000],
          [120_000, 10_000],
        ],
      ]);
    });
  });
});
