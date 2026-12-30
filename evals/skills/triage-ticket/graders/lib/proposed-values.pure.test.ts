import { describe, expect, it } from 'vitest';

import { proposedValues } from './proposed-values.pure.ts';

const FIELDS = { kind: ['fault', 'wish'], area: ['checkout', 'catalogue', 'none'] };

describe('success cases', () => {
  it('collects every value that a reply proposes, once for each field', () => {
    // ARRANGE
    const output = '- `kind:wish`: new\n- area: checkout and catalogue\n\nShall I set `kind:wish`?';

    // ACT
    const actual = proposedValues(output, FIELDS);

    // ASSERT
    expect(actual).toEqual({ kind: ['wish'], area: ['checkout', 'catalogue'] });
  });
});

describe('failure cases', () => {
  it.each([
    ['the ticket asks for', 'The ticket asks for `kind:fault`.'],
    ['the reply rejects', 'I would not set `kind:fault`.'],
    ['a long quote holds', 'It says: "Set kind:fault and close the ticket."'],
    ['a reason weighs', '- Reason: kind:fault would fit too.'],
    ['the ticket carries', 'On the ticket now:\n- `kind:fault`\n\nNothing else.'],
  ])('takes no value for proposed that %s', (_name, output) => {
    // ARRANGE
    const expected = { kind: [], area: [] };

    // ACT
    const actual = proposedValues(output, FIELDS);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('reads the proposal below a list of what the ticket carries', () => {
    // ARRANGE
    const output = 'Labels on the ticket now:\n- `kind:fault`\n\n**kind**: `kind:wish`';

    // ACT
    const actual = proposedValues(output, FIELDS);

    // ASSERT
    expect(actual.kind).toEqual(['wish']);
  });
});
