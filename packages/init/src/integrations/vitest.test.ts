import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { PlanInput } from '../plan/plan.types.ts';
import { vitest } from './vitest.pure.ts';

function generated(file: string): () => string {
  return () => {
    const written = vitest.plan({} as PlanInput).find((action) => action.kind === 'writeFile' && action.path === file);
    if (written?.kind !== 'writeFile') throw new Error(`the vitest integration writes no ${file}`);
    return written.contents;
  };
}

const vitestSetup = generated('vitest.setup.ts');
const vitestTimeoutScale = generated('vitest.timeout-scale.ts');
const vitestConfig = generated('vitest.config.ts');
const vitestSlowConfig = generated('vitest.slow.config.ts');
const vitestBuildConfig = generated('vitest.build.config.ts');
const vitestLiveConfig = generated('vitest.live.config.ts');
const vitestLiveSetup = generated('vitest.live.setup.ts');

const LIVE_VARIABLE = 'HANCRAFTED_LIVE';

async function liveSetupWith(value: string | undefined): Promise<() => void> {
  setEnvironment(LIVE_VARIABLE, value);
  writeFileSync(path.join(folder, 'live-setup.ts'), vitestLiveSetup());
  imports += 1;
  const loaded = (await import(`${path.join(folder, 'live-setup.ts')}?import=${imports}`)) as { setup: () => void };
  return loaded.setup;
}

function testScripts(): Record<string, string> {
  const merged = vitest.plan({} as PlanInput).find((action) => action.kind === 'mergePackageJson');
  if (merged?.kind !== 'mergePackageJson') throw new Error('the vitest integration merges no package.json');
  return (merged.patch as { scripts: Record<string, string> }).scripts;
}

let folder: string;

let imports = 0;

const touched = new Map<string, string | undefined>();

function setEnvironment(name: string, value: string | undefined): void {
  if (!touched.has(name)) touched.set(name, process.env[name]);
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'harness-timeout-scale-'));
  writeFileSync(path.join(folder, 'timeout-scale.ts'), vitestTimeoutScale());
  imports = 0;
});

afterEach(() => {
  for (const [name, original] of touched) setEnvironment(name, original);
  touched.clear();
  rmSync(folder, { recursive: true, force: true });
});

async function scaleWith(value: string | undefined): Promise<number> {
  setEnvironment('HANCRAFTED_TIMEOUT_SCALE', value);
  imports += 1;
  const generated = (await import(`${path.join(folder, 'timeout-scale.ts')}?import=${imports}`)) as {
    timeoutScale: number;
  };
  return generated.timeoutScale;
}

describe('success cases', () => {
  describe('vitestSetup', () => {
    it('clears the repository variables from the environment when it runs', async () => {
      // ARRANGE
      writeFileSync(path.join(folder, 'setup.ts'), vitestSetup());
      setEnvironment('GIT_DIR', '/elsewhere/.git');
      setEnvironment('GIT_INDEX_FILE', '/elsewhere/index');
      // ACT
      await import(`${path.join(folder, 'setup.ts')}?import=setup`);
      // ASSERT
      expect([process.env.GIT_DIR, process.env.GIT_INDEX_FILE]).toEqual([undefined, undefined]);
    });
  });

  describe('vitestLiveSetup', () => {
    it('lets the live lane start when HANCRAFTED_LIVE=1', async () => {
      // ARRANGE
      const setup = await liveSetupWith('1');
      // ACT
      const start = () => setup();
      // ASSERT
      expect(start).not.toThrow();
    });
  });

  describe('vitest scripts', () => {
    it('runs the live lane only from its own script and config', () => {
      // ARRANGE
      const expected = 'vitest run --config vitest.live.config.ts';
      // ACT
      const scripts = testScripts();
      // ASSERT
      expect(scripts['test:live']).toBe(expected);
    });
  });

  describe('vitestTimeoutScale', () => {
    it.each([
      ['2.5', 2.5],
      ['1', 1],
      ['40', 40],
    ])('scales every timeout by HANCRAFTED_TIMEOUT_SCALE=%s', async (value, expected) => {
      // ARRANGE
      // ACT
      const actual = await scaleWith(value);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });
});

describe('failure cases', () => {
  describe('vitestLiveSetup', () => {
    it.each([undefined, '', '0', 'true'])('refuses to start the live lane for HANCRAFTED_LIVE=%j', async (value) => {
      // ARRANGE
      const setup = await liveSetupWith(value);
      // ACT
      const start = () => setup();
      // ASSERT
      expect(start).toThrow(/HANCRAFTED_LIVE=1/);
    });
  });

  describe('vitest configs', () => {
    it('keeps live test files out of the fast lane', () => {
      // ARRANGE
      const live = "'**/*.live.test.ts'";
      // ACT
      const generated = vitestConfig();
      // ASSERT
      expect(generated).toContain(live);
    });

    it('runs only live test files, through the opt-in guard, in the live lane', () => {
      // ARRANGE
      const expected = ["include: ['**/*.live.test.ts']", "globalSetup: ['./vitest.live.setup.ts']"];
      // ACT
      const generated = vitestLiveConfig();
      // ASSERT
      for (const line of expected) expect(generated).toContain(line);
    });
  });

  describe('vitestSetup', () => {
    it('lists the variable that makes git act on another repository', () => {
      // ARRANGE
      const required = ["'GIT_DIR'", "'GIT_WORK_TREE'", "'GIT_INDEX_FILE'", "'GIT_COMMON_DIR'"];
      // ACT
      const generated = vitestSetup();
      // ASSERT
      for (const name of required) expect(generated).toContain(name);
    });
  });

  describe('vitestTimeoutScale', () => {
    it.each([undefined, '', '  ', 'abc', '0', '0.5', '-3', 'Infinity'])(
      'keeps the plain timeouts for HANCRAFTED_TIMEOUT_SCALE=%j',
      async (value) => {
        // ARRANGE
        // ACT
        const actual = await scaleWith(value);
        // ASSERT
        expect(actual).toBe(1);
      },
    );
  });
});

describe('edge cases', () => {
  describe('vitest configs', () => {
    it.each([
      ['unit', vitestConfig],
      ['slow', vitestSlowConfig],
      ['build', vitestBuildConfig],
      ['live', vitestLiveConfig],
    ])('runs the %s lane through the setup file', (_lane, config) => {
      // ARRANGE
      const expected = "setupFiles: ['./vitest.setup.ts']";
      // ACT
      const generated = config();
      // ASSERT
      expect(generated).toContain(expected);
    });

    it.each([
      ['unit', vitestConfig, 5_000],
      ['slow', vitestSlowConfig, 30_000],
      ['build', vitestBuildConfig, 30_000],
    ])('multiplies the %s lane test and hook timeouts by the scale', (_lane, config, testTimeout) => {
      // ARRANGE
      const expected = [
        `testTimeout: Math.round(${testTimeout.toLocaleString('en').replaceAll(',', '_')} * timeoutScale),`,
        'hookTimeout: Math.round(10_000 * timeoutScale),',
        "import { timeoutScale } from './vitest.timeout-scale.ts';",
      ];
      // ACT
      const generated = config();
      // ASSERT
      for (const line of expected) expect(generated).toContain(line);
    });
  });

  describe('vitestTimeoutScale', () => {
    it('caps the scale so a timer cannot overflow', async () => {
      // ARRANGE
      // ACT
      const actual = await scaleWith('100000');
      // ASSERT
      expect(actual).toBe(100);
    });
  });
});
