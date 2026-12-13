import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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

async function providedScales(config: string, scale: string): Promise<unknown[]> {
  process.env[SCALE_VARIABLE] = scale;
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    return vitest.projects
      .filter((project) => ['cli', 'verify'].includes(project.name))
      .map((project) => (project.config.provide as Record<string, unknown>).timeoutScale);
  } finally {
    await vitest.close();
  }
}

const FIXED_TIMEOUT = /^\s*\}, \d[\d_]*\);$|^\s*\d[\d_]*,?\n\s*\);$/m;

const WORKSPACES = ['kernel', 'host', 'slots', 'verify', 'markdown', 'adr', 'cli'];

function testFilesWithFixedTimeouts(): string[] {
  return WORKSPACES.flatMap((name) => {
    const source = join(repository, 'packages', name, 'src');
    return readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.test.ts'))
      .filter((file) => FIXED_TIMEOUT.test(readFileSync(join(source, file), 'utf8')))
      .map((file) => join(name, file));
  });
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

    it('hand the timeout scale to the tests, so a test that sets its own timeout can stretch it', async () => {
      // ARRANGE
      const scale = '3';
      // ACT
      const actual = [
        await providedScales('vitest.config.ts', scale),
        await providedScales('vitest.slow.config.ts', scale),
      ];
      // ASSERT
      expect(actual).toEqual([
        [3, 3],
        [3, 3],
      ]);
    });
  });

  describe('the test files of this repository', () => {
    it('pass no fixed number as a per-test timeout, which would override the stretched config', () => {
      // ARRANGE
      // ACT
      const actual = testFilesWithFixedTimeouts();
      // ASSERT
      expect(actual).toEqual([]);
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
