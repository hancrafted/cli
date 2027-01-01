import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Lease, LeaseId } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { Step } from '../plan/plan.types.ts';
import { execStep } from './exec-step.impure.ts';

const root = '/project' as AbsolutePath;
const lease: Lease = { id: 'l' as LeaseId, cpu: 4, timeoutScale: 1, environment: {}, release: () => undefined };
const lint: Step = { name: 'lint', command: 'oxlint', args: ['--type-aware'], lane: 'code' };
const fast: Step = { name: 'test', command: 'vitest', args: ['run'], lane: 'code', test: { suite: 'fast' } };

const context = (seed: MemorySeed = {}) => {
  const ports = memoryPorts({
    variables: { PATH: '/usr/bin', GIT_DIR: '/elsewhere', GIT_INDEX_FILE: '/elsewhere/index.lock' },
    ...seed,
  });
  return { ports, root };
};

describe('success cases', () => {
  describe('execStep', () => {
    it('runs the command in the root with node_modules/.bin first on PATH and no git repository variables', async () => {
      // ARRANGE
      const target = context();
      // ACT
      await execStep(lint, lease, target);
      // ASSERT
      const [request] = target.ports.ran();
      expect(request?.cwd).toBe(root);
      expect(request?.args).toEqual(['--type-aware']);
      expect(request?.environment).toEqual({
        PATH: '/project/node_modules/.bin:/usr/bin',
        HANCRAFTED_TIMEOUT_SCALE: '1',
      });
    });

    it('tells the command how much to stretch its timeouts by handing it the timeout scale of its lease', async () => {
      // ARRANGE
      const target = context();
      const loaded: Lease = { ...lease, timeoutScale: 3 };
      // ACT
      await execStep(fast, loaded, target);
      // ASSERT
      expect(target.ports.ran()[0]?.environment.HANCRAFTED_TIMEOUT_SCALE).toBe('3');
    });

    it('hands the command the environment its lease says children inherit', async () => {
      // ARRANGE
      const target = context();
      const inherited: Lease = { ...lease, environment: { HANCRAFTED_LEASE: 'l:4' } };
      // ACT
      await execStep(lint, inherited, target);
      // ASSERT
      expect(target.ports.ran()[0]?.environment.HANCRAFTED_LEASE).toBe('l:4');
    });

    it('reports the timeout scale of its lease beside the run, so a later check can stretch its own limits', async () => {
      // ARRANGE
      const target = context();
      const loaded: Lease = { ...lease, timeoutScale: 4 };
      // ACT
      const run = await execStep(fast, loaded, target);
      // ASSERT
      expect(run.timeoutScale).toBe(4);
    });

    it('returns the exit code and the output of the command, stdout first', async () => {
      // ARRANGE
      const target = context({ respond: () => ({ code: 3, stdout: 'out\n', stderr: 'err\n', milliseconds: 0 }) });
      // ACT
      const run = await execStep(lint, lease, target);
      // ASSERT
      expect(run).toMatchObject({ code: 3, output: 'out\nerr\n' });
    });

    it('hands a fast test step the lease workers and the json report, then reads and removes the report', async () => {
      // ARRANGE
      const report = { testResults: [] };
      const respond: MemorySeed['respond'] = (request, files) => {
        files.write(
          request.args.find((arg) => arg.startsWith('--outputFile.json='))?.split('=')[1] ?? '',
          JSON.stringify(report),
        );
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      };
      const target = context({ respond });
      // ACT
      const run = await execStep(fast, lease, target);
      // ASSERT
      const args = target.ports.ran()[0]?.args ?? [];
      expect(args.slice(0, 2)).toEqual(['run', '--maxWorkers=4']);
      expect(run.report).toEqual(report);
      expect(target.ports.fs.kindOf('/tmp/harness-verify-1' as AbsolutePath, false)).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('execStep', () => {
    it('reports no report when the test run wrote none', async () => {
      // ARRANGE
      const target = context();
      // ACT
      const run = await execStep(fast, lease, target);
      // ASSERT
      expect(run.report).toBeUndefined();
    });

    it('counts a command killed by a signal as a failure', async () => {
      // ARRANGE
      const target = context({ respond: () => ({ code: null, stdout: '', stderr: '', milliseconds: 0 }) });
      // ACT
      const run = await execStep(lint, lease, target);
      // ASSERT
      expect(run.code).toBe(1);
    });

    it('removes the report folder when the command cannot start', async () => {
      // ARRANGE
      const target = context({
        respond: () => {
          throw new Error('ENOENT');
        },
      });
      // ACT
      const outcome = execStep(fast, lease, target);
      // ASSERT
      await expect(outcome).rejects.toThrow('ENOENT');
      expect(target.ports.fs.kindOf('/tmp/harness-verify-1' as AbsolutePath, false)).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('execStep', () => {
    it('adds no test arguments and no report to a step that is not a test', async () => {
      // ARRANGE
      const target = context();
      // ACT
      const run = await execStep(lint, lease, target);
      // ASSERT
      expect(target.ports.ran()[0]?.args).toEqual(['--type-aware']);
      expect(run.report).toBeUndefined();
    });

    it('measures the step with the clock port', async () => {
      // ARRANGE
      const respond = async () => {
        await ports.clock.sleep(250);
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      };
      const ports = memoryPorts({ respond });
      // ACT
      const run = await execStep(lint, lease, { ports, root });
      // ASSERT
      expect(run.milliseconds).toBe(250);
    });
  });
});
