import { describe, expect, it } from 'vitest';
import { agentCases, isolatedStartOf } from './support/agent-cases.ts';

describe('success cases', () => {
  it.each(agentCases('isolated-start', 'success'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await isolatedStartOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(agentCases('isolated-start', 'failure'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await isolatedStartOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each(agentCases('isolated-start', 'edge'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await isolatedStartOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});
