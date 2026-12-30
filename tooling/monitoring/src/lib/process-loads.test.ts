import { describe, expect, it } from 'vitest';
import { processLoadsOf } from './process-loads.pure.ts';

describe('success cases', () => {
  it('adds up the gate tools of one checkout', () => {
    // ARRANGE
    const list = [
      ' 50.0 node /work/alpha/node_modules/.bin/vitest run',
      '150.0 node --require /work/alpha/node_modules/vitest/forks.js',
    ].join('\n');
    const expected = [{ checkout: 'alpha', processes: 2, cores: 2 }];
    // ACT
    const loads = processLoadsOf(list);
    // ASSERT
    expect(loads).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('leaves out a program that is no gate tool', () => {
    // ARRANGE
    const list = ' 90.0 node /work/alpha/node_modules/.bin/vite dev';
    // ACT
    const loads = processLoadsOf(list);
    // ASSERT
    expect(loads).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names the temporary checkout of a hook by its purpose', () => {
    // ARRANGE
    const list = ' 10.0 node /cache/hancrafted/verify-worktrees/62673-65cb/node_modules/.bin/vitest run';
    const name = 'hook snapshot';
    // ACT
    const loads = processLoadsOf(list);
    // ASSERT
    expect(loads.map(({ checkout }) => checkout)).toEqual([name]);
  });
});
