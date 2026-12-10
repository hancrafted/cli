import { describe, expect, it } from 'vitest';
import { runProcess } from './process.ts';

const request = (script: string, extra = {}) => ({
  command: 'bash',
  args: ['-c', script],
  cwd: process.cwd(),
  env: process.env,
  timeoutMilliseconds: 5_000,
  ...extra,
});

describe('runProcess', () => {
  describe('success cases', () => {
    it('returns stdout and the exit code of a finished process', async () => {
      // ACT
      const result = await runProcess(request('echo hi; exit 3'));

      // ASSERT
      expect(result).toMatchObject({ stdout: 'hi\n', exitCode: 3, timedOut: false });
    });
  });

  describe('failure cases', () => {
    it('marks a process that ran past its timeout as timed out', async () => {
      // ACT
      const result = await runProcess(request('sleep 30', { timeoutMilliseconds: 100 }));

      // ASSERT
      expect(result.timedOut).toBe(true);
      expect(result.exitCode).toBe(-1);
    });

    it('kills a process that ignores SIGTERM', async () => {
      // ARRANGE
      const script = 'trap "" TERM; while true; do sleep 0.05; done';

      // ACT
      const result = await runProcess(request(script, { timeoutMilliseconds: 100, killGraceMilliseconds: 100 }));

      // ASSERT
      expect(result.timedOut).toBe(true);
    }, 10_000);
  });
});
