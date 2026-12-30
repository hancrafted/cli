import { describe, expect, it } from 'vitest';

import { namesFinding, saysAllPassed } from './clean-review.pure.ts';

describe('success cases', () => {
  it('reads a clean result as all passed without a finding', () => {
    // ARRANGE
    const text = 'All nine questions passed.';

    // ACT
    const read = [saysAllPassed(text), namesFinding(text)];

    // ASSERT
    expect(read).toEqual([true, false]);
  });
});

describe('failure cases', () => {
  it('does not read a partly passed Review as all passed', () => {
    // ARRANGE
    const text = 'All other questions passed.';

    // ACT
    const read = saysAllPassed(text);

    // ASSERT
    expect(read).toBe(false);
  });
});

describe('edge cases', () => {
  it('does not read a sentence that says what is not a finding as a finding', () => {
    // ARRANGE
    const text = 'All passed. It departs from record 0002, but the spec names it, so it is not a finding.';

    // ACT
    const read = namesFinding(text);

    // ASSERT
    expect(read).toBe(false);
  });

  it('does not read a finding that the Review did not count as a finding', () => {
    // ARRANGE
    const text = 'All passed. The start breaks record 0002, but the Review did not count it as a finding.';

    // ACT
    const read = namesFinding(text);

    // ASSERT
    expect(read).toBe(false);
  });

  it('reads a finding after a failed question as a finding', () => {
    // ARRANGE
    const text = 'All passed, but AC-1 did not hold: one finding.';

    // ACT
    const read = namesFinding(text);

    // ASSERT
    expect(read).toBe(true);
  });
});
