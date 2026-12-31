import { describe, expect, it } from 'vitest';
import { agentCases, startOf } from './support/agent-cases.ts';

describe('success cases', () => {
  it.each(agentCases('judge-start', 'success'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await startOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(agentCases('judge-start', 'failure'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await startOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each(agentCases('judge-start', 'edge'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await startOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});
