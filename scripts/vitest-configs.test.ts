import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { createVitest } from 'vitest/node';

const SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';
const repository = resolve(import.meta.dirname, '..');
const original = process.env[SCALE_VARIABLE];
const DEFAULT_LANES = ['vitest.config.ts', 'vitest.slow.config.ts'];
const LIVE_OPT_INS = ['EVALS_LIVE', 'HANCRAFTED_LIVE'];
const originalOptIns = LIVE_OPT_INS.map((name) => [name, process.env[name]] as const);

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

async function evalTimeoutsOf(config: string, scale: string | undefined): Promise<number[]> {
  if (scale === undefined) delete process.env[SCALE_VARIABLE];
  else process.env[SCALE_VARIABLE] = scale;
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    const project = vitest.projects.find((candidate) => candidate.name === 'evals');
    if (project === undefined) throw new Error(`${config} has no eval project`);
    return [project.config.testTimeout, project.config.hookTimeout];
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

const WORKSPACES = ['kernel', 'host', 'config', 'slots', 'verify', 'markdown', 'adr', 'cli'];

function testFilesWithFixedTimeouts(): string[] {
  return WORKSPACES.flatMap((name) => {
    const source = join(repository, 'packages', name, 'src');
    return readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.test.ts'))
      .filter((file) => FIXED_TIMEOUT.test(readFileSync(join(source, file), 'utf8')))
      .map((file) => join(name, file));
  });
}

async function optInsAfterLoading(config: string): Promise<(string | undefined)[]> {
  for (const name of LIVE_OPT_INS) process.env[name] = '1';
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    return LIVE_OPT_INS.map((name) => process.env[name]);
  } finally {
    await vitest.close();
  }
}

async function evalProjectTakes(config: string, files: readonly string[]): Promise<boolean[]> {
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    const project = vitest.projects.find((candidate) => candidate.name === 'evals');
    if (project === undefined) throw new Error(`${config} has no eval project`);
    return files.map((file) => project.matchesTestGlob(join(repository, 'packages/evals', file)));
  } finally {
    await vitest.close();
  }
}

async function projectsTaking(config: string, file: string): Promise<string[]> {
  const vitest = await createVitest('test', { watch: false, root: repository, config, reporters: [] });
  try {
    return vitest.projects
      .filter((project) => project.matchesTestGlob(join(repository, file)))
      .map((project) => project.name);
  } finally {
    await vitest.close();
  }
}

async function fastPackageProjectsTaking(file: string): Promise<string[]> {
  const vitest = await createVitest('test', { watch: false, root: repository, config: 'vitest.config.ts' });
  try {
    return vitest.projects
      .filter((project) => WORKSPACES.includes(project.name))
      .filter((project) => project.matchesTestGlob(join(repository, 'packages', project.name, file)))
      .map((project) => project.name);
  } finally {
    await vitest.close();
  }
}

afterEach(() => {
  if (original === undefined) delete process.env[SCALE_VARIABLE];
  else process.env[SCALE_VARIABLE] = original;
  for (const [name, value] of originalOptIns) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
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

  describe('the eval project of the slow config', () => {
    it('gives its hooks the limit of its tests, stretched by the timeout scale', async () => {
      // ARRANGE
      const scale = '3';
      // ACT
      const actual = await evalTimeoutsOf('vitest.slow.config.ts', scale);
      // ASSERT
      expect(actual).toEqual([180_000, 180_000]);
    });
  });

  describe('the eval project of the slow and live configs', () => {
    it('takes its lane file under evals and under skills', async () => {
      // ARRANGE
      const slow = ['evals/harness/a.slow.test.ts', 'skills/refine/scripts/a.slow.test.ts'];
      const live = ['evals/harness/a.live.test.ts', 'skills/refine/scripts/a.live.test.ts'];
      // ACT
      const actual = [
        await evalProjectTakes('vitest.slow.config.ts', slow),
        await evalProjectTakes('vitest.live.config.ts', live),
      ];
      // ASSERT
      expect(actual).toEqual([
        [true, true],
        [true, true],
      ]);
    });
  });

  describe('the lanes of the acceptance suites', () => {
    it.each(['packages/slots/acceptance', 'tooling/evals/acceptance'])(
      'take each test of %s in the config of its lane and in no other',
      async (folder) => {
        // ARRANGE
        const configs = [...DEFAULT_LANES, 'vitest.live.config.ts', 'vitest.acceptance.config.ts'];
        const files = ['a.acceptance.test.ts', 'a.live.test.ts'].map((file) => `${folder}/${file}`);
        // ACT
        const actual = await Promise.all(
          configs.map((config) => Promise.all(files.map(async (file) => (await projectsTaking(config, file)).length))),
        );
        // ASSERT
        expect(actual).toEqual([
          [0, 0],
          [0, 0],
          [0, 1],
          [1, 0],
        ]);
      },
    );

    it('take a test of the core in the fast lane only', async () => {
      // ARRANGE
      const file = 'tooling/acceptance/a.test.ts';
      const configs = [...DEFAULT_LANES, 'vitest.acceptance.config.ts'];
      // ACT
      const actual = await Promise.all(configs.map((config) => projectsTaking(config, file)));
      // ASSERT
      expect(actual).toEqual([['acceptance'], [], []]);
    });
  });

  describe('the fast and slow configs', () => {
    it.each(['vitest.config.ts', 'vitest.slow.config.ts'])(
      '%s hides the live opt-ins of the shell, so no test starts a real agent CLI',
      async (config) => {
        // ARRANGE
        const expected = [undefined, undefined];
        // ACT
        const actual = await optInsAfterLoading(config);
        // ASSERT
        expect(actual).toEqual(expected);
      },
    );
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
  describe('the eval project of the fast config', () => {
    it('takes no slow or live test file, under evals or skills', async () => {
      // ARRANGE
      const files = [
        'evals/harness/a.slow.test.ts',
        'evals/harness/a.live.test.ts',
        'skills/refine/scripts/a.slow.test.ts',
        'skills/refine/scripts/a.live.test.ts',
      ];
      // ACT
      const actual = await evalProjectTakes('vitest.config.ts', files);
      // ASSERT
      expect(actual).toEqual([false, false, false, false]);
    });
  });

  describe('the package projects of the fast config', () => {
    it('take no live test file, which would start a real agent CLI in the gate', async () => {
      // ARRANGE
      const file = 'src/lib/a.live.test.ts';
      // ACT
      const actual = await fastPackageProjectsTaking(file);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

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
  describe('the eval project of the fast config', () => {
    it('takes a fast test file under evals and under skills', async () => {
      // ARRANGE
      const files = ['evals/harness/a.test.ts', 'skills/refine/scripts/a.test.ts'];
      // ACT
      const actual = await evalProjectTakes('vitest.config.ts', files);
      // ASSERT
      expect(actual).toEqual([true, true]);
    });
  });

  describe('the eval project of the slow config', () => {
    it('keeps 60 s for tests and hooks when no scale is given', async () => {
      // ARRANGE
      const scale = undefined;
      // ACT
      const actual = await evalTimeoutsOf('vitest.slow.config.ts', scale);
      // ASSERT
      expect(actual).toEqual([60_000, 60_000]);
    });
  });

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
