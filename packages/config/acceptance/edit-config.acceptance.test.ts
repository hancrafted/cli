import { describe, expect, it } from 'vitest';
import { configCases, editOf } from './support/config-cases.ts';

describe('success cases', () => {
  it.each(configCases('edit-config', 'success'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = editOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(configCases('edit-config', 'failure'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = editOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.each(configCases('edit-config', 'edge'))('$title', (configCase) => {
    // ARRANGE
    const { expected } = configCase;

    // ACT
    const actual = editOf(configCase);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
