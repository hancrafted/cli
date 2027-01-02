import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { Plan, Step } from '../plan/plan.types.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { settingsReader, verifyConfig } from '../testing/project-settings.testing.ts';
import { gateAt } from './gate-at.impure.ts';

const checkout = '/project' as AbsolutePath;
const snapshot = '/snapshot' as AbsolutePath;
const OXLINT: Step = { name: 'lint', command: 'oxlint', args: [], lane: 'code', requires: { bin: 'oxlint' } };

const plan = (name: string, extra: Partial<Plan> = {}): Plan => ({
  name: 'push',
  label: `verify:${name}`,
  preflight: true,
  audience: 'ci',
  priority: 'other',
  phases: [[OXLINT]],
  ...extra,
});

const checkoutOnly = {
  '/project/package.json': '{}',
  '/project/node_modules/.bin/oxlint': '#!/bin/sh',
  '/snapshot/package.json': '{}',
};

const healthy = { ...checkoutOnly, '/snapshot/node_modules/.bin/oxlint': '#!/bin/sh' };

const gitAnswers = (request: ProcessRequest) => ({
  code: 0,
  stdout: request.args.includes('--git-common-dir') ? '/project/.git\n' : '',
  stderr: '',
  milliseconds: 0,
});

function setup(seed: MemorySeed = {}) {
  const ports = memoryPorts({
    files: healthy,
    directories: ['/project/node_modules', '/snapshot/node_modules'],
    cores: 4,
    respond: gitAnswers,
    ...seed,
  });
  const pool = grantingPool();
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const session = {
    ports: { ...ports, slots: pool },
    cwd: checkout,
    io,
    readSettings: settingsReader(ports.fs, () => checkout),
  };
  const config = verifyConfig();
  const run = (planned: Plan, notes: string[] = [], budget = config.testBudgetMilliseconds) =>
    gateAt(session, snapshot, { plan: planned, notes, config: { ...config, testBudgetMilliseconds: budget } });
  const ranHere = () => ports.ran().filter((request) => request.command === 'oxlint').length;
  return { pool, printed, run, ranHere };
}

describe('success cases', () => {
  describe('gateAt', () => {
    it('prints the notes, then the preflight, then runs the plan at the root under an owner naming it', async () => {
      // ARRANGE
      const { pool, printed, run, ranHere } = setup();
      // ACT
      const passed = await run(plan('push abc'), ['a build input changed: building']);
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.slice(0, 2)).toEqual([
        'a build input changed: building\n',
        '✔ preflight: node_modules, hooks and links are healthy\n',
      ]);
      expect(printed.at(-1)).toBe('✔ verify:push abc: PASS\n');
      expect(ranHere()).toBe(1);
      expect(pool.owners).toEqual([{ repo: '/project/.git', worktree: '/snapshot', label: 'verify:push abc:lint' }]);
    });
  });
});

describe('failure cases', () => {
  describe('gateAt', () => {
    it('fails before any step, and names the violations, when the preflight finds the root broken', async () => {
      // ARRANGE
      const { printed, run, ranHere } = setup({ files: checkoutOnly, directories: ['/project/node_modules'] });
      // ACT
      const passed = await run(plan('push abc'), ['a note']);
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.join('')).toContain('preflight [node-modules-missing]');
      expect(printed[0]).toBe('a note\n');
      expect(ranHere()).toBe(0);
    });

    it('fails, running nothing, when the checkout has a tool the root lacks', async () => {
      // ARRANGE
      const { printed, run, ranHere } = setup({ files: checkoutOnly });
      // ACT
      const passed = await run(plan('push abc', { preflight: false }));
      // ASSERT
      expect(passed).toBe(false);
      expect(printed).toContain('✖ lint: oxlint is installed in /project but not found in /snapshot\n');
      expect(ranHere()).toBe(0);
    });

    it('measures the test budget of the config it was planned with', async () => {
      // ARRANGE
      const report = {
        testResults: [{ name: '/snapshot/a.test.ts', assertionResults: [{ fullName: 'a', duration: 2_000 }] }],
      };
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        const target = request.args.find((arg) => arg.startsWith('--outputFile.json='))?.split('=')[1];
        if (target !== undefined) files.write(target, JSON.stringify(report));
        return gitAnswers(request);
      };
      const vitest: Step = { name: 'test', command: 'vitest', args: [], lane: 'code', test: { suite: 'fast' } };
      const { printed, run } = setup({ respond });
      // ACT
      const passed = await run(plan('push abc', { preflight: false, phases: [[vitest]] }), [], 1_000);
      // ASSERT
      expect(passed).toBe(false);
      expect(printed.at(-1)).toBe('✖ verify:push abc: FAIL in the test budget\n');
    });
  });
});

describe('edge cases', () => {
  describe('gateAt', () => {
    it('runs no preflight for a plan that asks for none, though the root is broken', async () => {
      // ARRANGE
      const { printed, run, ranHere } = setup({ directories: ['/project/node_modules'] });
      // ACT
      const passed = await run(plan('quick', { preflight: false }));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('preflight');
      expect(ranHere()).toBe(1);
    });

    it('skips a step whose tool neither the checkout nor the root has', async () => {
      // ARRANGE
      const bare = { '/project/package.json': '{}', '/snapshot/package.json': '{}' };
      const { printed, run, ranHere } = setup({ files: bare });
      // ACT
      const passed = await run(plan('push abc', { preflight: false }));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain('○ lint skipped (oxlint is not installed)\n');
      expect(ranHere()).toBe(0);
    });
  });
});
