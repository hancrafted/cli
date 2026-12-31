import { describe, expect, it } from 'vitest';
import { linesInAnyOrder, withOpenText } from './open-text.ts';

describe('success cases', () => {
  it.each([
    ['took 12 ms\n', 'took {{any}} ms\n'],
    ['a (1) b (2)\n', 'a ({{any}}) b ({{any}})\n'],
  ])('accepts %j for %j', (actual, expected) => {
    // ARRANGE
    const text = actual;

    // ACT
    const shown = withOpenText(text, expected);

    // ASSERT
    expect(shown).toBe(expected);
  });

  it('accepts lines in another order', () => {
    // ARRANGE
    const expected = 'lint {{any}}\nlint fixed\n';

    // ACT
    const shown = linesInAnyOrder('lint fixed\nlint 3s\n', expected);

    // ASSERT
    expect(shown).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['failed after 12 ms\n', 'took {{any}} ms\n'],
    ['took 12 ms\nextra\n', 'took {{any}} ms\n'],
    ['', 'took {{any}} ms\n'],
    ['axb\n', 'a.b\n'],
  ])('shows the difference between %j and %j', (actual, expected) => {
    // ARRANGE
    const text = actual;

    // ACT
    const shown = [withOpenText(text, expected), linesInAnyOrder(text, expected)];

    // ASSERT
    expect(shown).not.toContain(expected);
  });
});

describe('edge cases', () => {
  it('does not accept a line that is missing or comes twice in any order', () => {
    // ARRANGE
    const expected = 'a\nb\n';

    // ACT
    const shown = ['a\n', 'a\nb\nb\n', 'a\na\n'].map((actual) => linesInAnyOrder(actual, expected));

    // ASSERT
    expect(shown).not.toContain(expected);
  });

  it('keeps a line that only a more exact expectation fits, so the order of parallel steps does not count', () => {
    // ARRANGE
    const expected = 'scale ({{any}}s)\n{{any}}\ntest ({{any}}s)\nPASS\n';

    // ACT
    const shown = linesInAnyOrder('test (0.0s)\nscale (0.0s)\n2.07\nPASS\n', expected);

    // ASSERT
    expect(shown).toBe(expected);
  });
});
