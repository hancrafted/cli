import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { budgetWithoutWaiting, waitingTime } from './budget.impure.ts';

function subject() {
  const { clock } = memoryPorts();
  const waiting = waitingTime(clock);
  const budget = budgetWithoutWaiting(clock, waiting);
  const wait = async (milliseconds: number): Promise<void> => {
    let end: () => void = () => undefined;
    const turn = waiting.during(new Promise<void>((resolve) => void (end = resolve)));
    await clock.sleep(milliseconds);
    end();
    await turn;
  };
  return { clock, budget, wait };
}

describe('success cases', () => {
  it('does not count the time that a run waits for its turn', async () => {
    // ARRANGE
    const { clock, budget, wait } = subject();
    // ACT
    await clock.sleep(1000);
    await wait(60_000);
    await clock.sleep(2000);
    // ASSERT
    expect(budget.spentMilliseconds()).toBe(3000);
  });
});

describe('failure cases', () => {
  it('ends a check that runs past the limit of its ticket', async () => {
    // ARRANGE
    const { clock, budget } = subject();
    let ended = 0;
    budget.clock.repeat(5000, () => void (ended += 1));
    // ACT
    await clock.sleep(5000);
    // ASSERT
    expect(ended).toBe(1);
  });
});

describe('edge cases', () => {
  it('holds the limit while the run waits, and ends it after the time of its own', async () => {
    // ARRANGE
    const { clock, budget, wait } = subject();
    let ended = 0;
    budget.clock.repeat(5000, () => void (ended += 1));
    // ACT
    await wait(60_000);
    const whileWaiting = ended;
    await clock.sleep(5000);
    // ASSERT
    expect([whileWaiting, ended]).toEqual([0, 1]);
  });
});
