import { describe, expect, it } from 'vitest';
import { agentCases, traitsOf } from './support/agent-cases.ts';

describe('success cases', () => {
  it.each(agentCases('agent-traits', 'success'))('$title', (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = traitsOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(agentCases('agent-traits', 'failure'))('$title', (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = traitsOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each(agentCases('agent-traits', 'edge'))('$title', (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = traitsOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});
