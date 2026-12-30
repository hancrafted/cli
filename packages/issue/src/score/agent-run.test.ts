import { describe, expect, it } from 'vitest';
import { caseRunOf, jevRunOf } from './agent-run.pure.ts';

const INHERITED = ['__proto__', 'constructor', 'toString'];

describe('success cases', () => {
  it('finds the run and the answer of Jev for a ticket', () => {
    // ARRANGE
    const agent = { kind: 'refused', problems: [] } as const;
    const jev = { kind: 'answered' } as const;
    // ACT
    const found = [caseRunOf({ results: { a: { agent } } }, 'a'), jevRunOf({ answers: { a: jev } }, 'a')];
    // ASSERT
    expect(found).toEqual([{ agent }, jev]);
  });
});

describe('failure cases', () => {
  it('finds nothing for a ticket that never ran', () => {
    // ARRANGE
    const id = 'a';
    // ACT
    const found = [caseRunOf({ results: {} }, id), jevRunOf({ answers: {} }, id)];
    // ASSERT
    expect(found).toEqual([undefined, undefined]);
  });
});

describe('edge cases', () => {
  it.each(INHERITED)('finds nothing for a ticket with the name %s that never ran', (id) => {
    // ARRANGE
    const nothing = [undefined, undefined];
    // ACT
    const found = [caseRunOf({ results: {} }, id), jevRunOf({ answers: {} }, id)];
    // ASSERT
    expect(found).toEqual(nothing);
  });
});
