import type { ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { countedCalls } from './counted-calls.impure.ts';

const REQUEST = {} as ProcessRequest;

const DONE: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 1 };

function slowProc(isFailing = false) {
  const running = { now: 0, most: 0 };
  const run = async (): Promise<ProcessResult> => {
    running.now += 1;
    running.most = Math.max(running.most, running.now);
    await Promise.resolve();
    running.now -= 1;
    if (isFailing) throw new Error('no gh');
    return DONE;
  };
  return { running, calls: countedCalls({ run }) };
}

describe('success cases', () => {
  it('makes every call, counts it, and makes at most eight at the same time', async () => {
    // ARRANGE
    const { running, calls } = slowProc();
    // ACT
    const actual = await Promise.all(Array.from({ length: 50 }, () => calls.proc.run(REQUEST)));
    // ASSERT
    expect([actual.length, calls.made(), running.most]).toEqual([50, 50, 8]);
  });
});

describe('failure cases', () => {
  it('goes on after calls that failed', async () => {
    // ARRANGE
    const { calls } = slowProc(true);
    // ACT
    const actual = await Promise.allSettled(Array.from({ length: 20 }, () => calls.proc.run(REQUEST)));
    // ASSERT
    expect(actual.map(({ status }) => status)).toEqual(Array.from({ length: 20 }, () => 'rejected'));
  });
});

describe('edge cases', () => {
  it('has made no call at first', () => {
    // ARRANGE
    const { calls } = slowProc();
    // ACT
    const actual = calls.made();
    // ASSERT
    expect(actual).toBe(0);
  });
});
