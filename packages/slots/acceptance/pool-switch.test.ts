import { describe, expect, it } from 'vitest';
import { CONFIG_FILE, writeFiles, type Variables } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  letTestsFinish,
  poolStatus,
  projectWithHeldTests,
  runOn,
  sharedMachine,
  testEvents,
  timeoutScaleOf,
} from './support/shared-machine.ts';

const NOT_FORCED = { HANCRAFTED_SLOTS: '' };
const POOL_OFF = { held: undefined, capacity: undefined, holding: [], waiting: [] };
const IDLE_POOL = { held: 0, capacity: 12, holding: [], waiting: [] };

function statusIn(config: string | undefined, env: Variables) {
  const machine = sharedMachine({ cores: 16 });
  const { folder } = projectWithHeldTests(machine, 'project');
  if (config !== undefined) writeFiles(folder, { [CONFIG_FILE]: config });
  return poolStatus(machine, { cwd: folder, env: { ...NOT_FORCED, ...env } });
}

describe('success cases', () => {
  describe('the pool is on', () => {
    it.each([
      ['the project config says so', '{"slots":"on"}', {}],
      ['HANCRAFTED_SLOTS says so and the project config does not', '{"slots":"off"}', { HANCRAFTED_SLOTS: 'on' }],
      ['HANCRAFTED_SLOTS says so on CI', undefined, { HANCRAFTED_SLOTS: 'on', CI: 'true' }],
    ])('when %s', (_, config, env) => {
      // ARRANGE
      const expected = IDLE_POOL;

      // ACT
      const status = statusIn(config, env);

      // ASSERT
      expect(status).toEqual(expected);
    });
  });

  describe('the pool is off', () => {
    it.each([
      ['nothing turns it on', undefined, {}],
      ['the project config says so', '{"slots":"off"}', {}],
      ['HANCRAFTED_SLOTS says so and the project config does not', '{"slots":"on"}', { HANCRAFTED_SLOTS: 'off' }],
      ['CI is set and HANCRAFTED_SLOTS is not', '{"slots":"on"}', { CI: 'true' }],
    ])('when %s', (_, config, env) => {
      // ARRANGE
      const expected = POOL_OFF;

      // ACT
      const status = statusIn(config, env);

      // ASSERT
      expect(status).toEqual(expected);
    });

    it('and slot says so', () => {
      // ARRANGE
      const machine = sharedMachine();
      const off = /slot pool: off/;

      // ACT
      const outcome = runOn(machine, ['slot'], { env: { HANCRAFTED_SLOTS: 'off' } });

      // ASSERT
      expect(outcome.status).toBe(0);
      expect(outcome.stdout).toMatch(off);
    });
  });
});

describe('failure cases', () => {
  describe('verify with the pool on and off', () => {
    it.each(['on', 'off'])('reports a failing test step alike: %s', (slots) => {
      // ARRANGE
      const machine = sharedMachine();
      const project = projectWithHeldTests(machine, 'failing', 'echo "one test failed"; exit 1');
      letTestsFinish(project);
      const failure = 'one test failed';

      // ACT
      const outcome = runOn(machine, ['verify', 'unit'], { cwd: project.folder, env: { HANCRAFTED_SLOTS: slots } });

      // ASSERT
      expect(outcome.status).toBe(1);
      expect(outcome.stdout).toContain(failure);
    });
  });
});

describe('edge cases', () => {
  describe('verify with the pool off', () => {
    it('gives a test step every core but one, whatever the slot profile says', () => {
      // ARRANGE
      const machine = sharedMachine({ cores: 16 });
      const project = projectWithHeldTests(machine, 'alone');
      letTestsFinish(project);
      const allCoresButOne = 15;

      // ACT
      runOn(machine, ['verify', 'unit'], { cwd: project.folder, env: { HANCRAFTED_SLOTS: 'off' } });

      // ASSERT
      expect(testEvents(machine)[0]?.workers).toBe(allCoresButOne);
    });
  });

  describe('the time limits of a test step with the pool on and off', () => {
    it.each(['on', 'off'])('stay as they are on an idle machine: %s', (slots) => {
      // ARRANGE
      const machine = sharedMachine({ idlePercent: 100 });
      const project = projectWithHeldTests(machine, 'idle');
      letTestsFinish(project);
      const unchanged = 1;

      // ACT
      runOn(machine, ['verify', 'unit'], { cwd: project.folder, env: { HANCRAFTED_SLOTS: slots } });

      // ASSERT
      expect(timeoutScaleOf(project)).toBe(unchanged);
    });

    it.each(['on', 'off'])('grow on a machine with one of ten cores idle: %s', (slots) => {
      // ARRANGE
      const machine = sharedMachine({ idlePercent: 10 });
      const project = projectWithHeldTests(machine, 'busy');
      letTestsFinish(project);
      const unchanged = 1;

      // ACT
      runOn(machine, ['verify', 'unit'], { cwd: project.folder, env: { HANCRAFTED_SLOTS: slots } });

      // ASSERT
      expect(timeoutScaleOf(project)).toBeGreaterThan(unchanged);
    });
  });
});
