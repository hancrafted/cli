import type { InterruptSignal, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { endingWith, type Ending } from './interruptible.ts';

function stoppable() {
  const handlers: ((signal: InterruptSignal) => void)[] = [];
  const errors: string[] = [];
  let cleaned = 0;
  const onInterrupt = (handler: (signal: InterruptSignal) => void) => {
    handlers.push(handler);
    return () => undefined;
  };
  const surroundings = {
    machine: { onInterrupt },
    io: { err: (text: string) => void errors.push(text) },
    cleanUp: () => void (cleaned += 1),
  };
  const fire = (signal: InterruptSignal) => handlers.forEach((handler) => handler(signal));
  return { surroundings, errors, fire, cleaned: () => cleaned };
}

describe('success cases', () => {
  it('ends as the work says and prints its problem', async () => {
    // ARRANGE
    const { surroundings, errors } = stoppable();
    const ending: Ending = { outcome: 'answeredNo', problem: 'no row ran\n' };
    // ACT
    const actual = await endingWith(surroundings, async () => ending);
    // ASSERT
    expect([actual, errors]).toEqual(['answeredNo', ['no row ran\n']]);
  });
});

describe('failure cases', () => {
  it.each<[InterruptSignal, Outcome]>([
    ['SIGTERM', 'terminated'],
    ['SIGINT', 'interrupted'],
  ])('keeps %s when storing the result throws after it, and still names the error', async (signal, expected) => {
    // ARRANGE
    const { surroundings, errors, fire } = stoppable();
    const work = async (): Promise<Ending> => {
      fire(signal);
      throw new Error('promptfoo.json is cut off');
    };
    // ACT
    const actual = await endingWith(surroundings, work);
    // ASSERT
    expect([actual, errors]).toEqual([expected, ['promptfoo.json is cut off\n']]);
  });
});

describe('edge cases', () => {
  it('hands on an error without a signal and cleans up', async () => {
    // ARRANGE
    const { surroundings, cleaned } = stoppable();
    // ACT
    const ending = endingWith(surroundings, () => Promise.reject(new Error('the disk is full')));
    // ASSERT
    await expect(ending).rejects.toThrow('the disk is full');
    expect(cleaned()).toBe(1);
  });
});
