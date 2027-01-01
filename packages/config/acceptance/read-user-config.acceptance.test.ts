import { describe, expect, it } from 'vitest';
import { configCases, userReadingOf } from './support/config-cases.ts';

describe('success cases', () => {
  it.each(configCases('read-user-config', 'success'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = userReadingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(configCases('read-user-config', 'failure'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = userReadingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.each(configCases('read-user-config', 'edge'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = userReadingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
