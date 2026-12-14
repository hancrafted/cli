import { describe, expect, it } from 'vitest';
import { runProcess } from './process.ts';

const request = (script: string, extra = {}) => ({
  command: 'bash',
  args: ['-c', script],
  cwd: process.cwd(),
  env: { PATH: '/usr/bin:/bin' },
  timeoutMilliseconds: 5_000,
  ...extra,
});

describe('success cases', () => {
  it('returns stdout and the exit code of a finished process', async () => {
    // ARRANGE
    const expected = { stdout: 'hi\n', exitCode: 3, timedOut: false };

    // ACT
    const result = await runProcess(request('echo hi; exit 3'));

    // ASSERT
    expect(result).toMatchObject(expected);
  });
});

describe('failure cases', () => {
  it('marks a process that ran past its timeout as timed out', async () => {
    // ARRANGE
    const overrun = request('sleep 30', { timeoutMilliseconds: 100 });

    // ACT
    const result = await runProcess(overrun);

    // ASSERT
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).toBe(-1);
  });
});

describe('edge cases', () => {
  it('kills a process that ignores SIGTERM', async () => {
    // ARRANGE
    const script = 'trap "" TERM; while true; do sleep 0.05; done';

    // ACT
    const result = await runProcess(request(script, { timeoutMilliseconds: 100, killGraceMilliseconds: 100 }));

    // ASSERT
    expect(result.timedOut).toBe(true);
  }, 10_000);
});
