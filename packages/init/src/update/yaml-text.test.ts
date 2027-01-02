import { describe, expect, it } from 'vitest';

import { withoutTopLevelText } from './yaml-text.pure.ts';

const VERSION = '/hancraftedVersion';

describe('success cases', () => {
  it.each([
    ['in single quotes', "hancraftedVersion: '0.3.0'\n", 'hancraftedVersion: \n'],
    ['in double quotes', 'hancraftedVersion: "0.3.0"\n', 'hancraftedVersion: \n'],
    ['without quotes', 'hancraftedVersion: 0.3.0\n', 'hancraftedVersion: \n'],
    ['before a comment', "hancraftedVersion: '0.3.0' # ours\n", 'hancraftedVersion:  # ours\n'],
    ['below other lines', "# ours\nhancraftedVersion: '0.3.0'\ninit: {}\n", '# ours\nhancraftedVersion: \ninit: {}\n'],
  ])('takes out only the text of a key %s', (_name, text, expected) => {
    // ARRANGE
    const pointer = VERSION;
    // ACT
    const actual = withoutTopLevelText(text, pointer);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['the key is missing', 'init: {}\n'],
    ['the key is in another section', "project:\n  hancraftedVersion: '0.3.0'\n"],
    ['the key is in a comment', "# hancraftedVersion: '0.3.0'\n"],
  ])('leaves the text as it is when %s', (_name, text) => {
    // ARRANGE
    const pointer = VERSION;
    // ACT
    const actual = withoutTopLevelText(text, pointer);
    // ASSERT
    expect(actual).toBe(text);
  });
});

describe('edge cases', () => {
  it('leaves a key without a value and the line after it as they are', () => {
    // ARRANGE
    const text = 'hancraftedVersion:\ninit: {}\n';
    // ACT
    const actual = withoutTopLevelText(text, VERSION);
    // ASSERT
    expect(actual).toBe(text);
  });
});
