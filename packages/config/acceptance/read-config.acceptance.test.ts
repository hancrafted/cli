import { describe, expect, it } from 'vitest';
import { configCases, readingOf } from './support/config-cases.ts';

describe('success cases', () => {
  it.each(configCases('read-config', 'success'))('$title', async (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = await readingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(configCases('read-config', 'failure'))('$title', async (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = await readingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.each(configCases('read-config', 'edge'))('$title', async (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = await readingOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
