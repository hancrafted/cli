import { describe, expect, it } from 'vitest';

import { auditNfrItems, nfrItemsOf } from './nfr-items.pure.ts';

const SPEC = '.scratch/refine/2026-12-11-show-words/spec.md';

describe('success cases', () => {
  it('reads a non-empty list of item labels from config', () => {
    // ARRANGE
    const config = { items: ['Security', 'Performance'] };
    const expected = ['Security', 'Performance'];

    // ACT
    const items = nfrItemsOf(config);

    // ASSERT
    expect(items).toEqual(expected);
  });

  it('classifies filled, empty, placeholder and missing NFR items in spec.md', () => {
    // ARRANGE
    const spec = [
      '- **Security:** <!-- Must-have. --> None identified: local input only.',
      '- **Performance:** <!-- Must-have. -->',
      '- **Availability:** TBD',
    ].join('\n');
    const expected = {
      path: SPEC,
      missing: ['Compatibility'],
      filled: ['Security', 'Availability'],
      empty: ['Performance'],
      placeholders: ['Availability'],
    };

    // ACT
    const audit = auditNfrItems({ [SPEC]: spec }, ['Security', 'Performance', 'Availability', 'Compatibility']);

    // ASSERT
    expect(audit).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['no config', undefined],
    ['no items key', {}],
    ['an empty list', { items: [] }],
    ['a non-string entry', { items: ['Security', 1] }],
  ])('returns undefined for %s', (_name, config) => {
    // ARRANGE
    const input = config;

    // ACT
    const items = nfrItemsOf(input);

    // ASSERT
    expect(items).toBeUndefined();
  });

  it('returns undefined when no spec.md changed', () => {
    // ARRANGE
    const files = { '.scratch/refine/2026-12-11-show-words/decisions.md': '# Decisions\n' };

    // ACT
    const audit = auditNfrItems(files, ['Security']);

    // ASSERT
    expect(audit).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('reads indented continuation lines and strips multiline HTML comments', () => {
    // ARRANGE
    const spec = [
      '- **Security:** <!-- Must-have.',
      '  Who may see what. -->',
      '- **Performance:** <!-- Must-have. -->',
      '  At most 10% more run time.',
    ].join('\n');
    const expected = {
      path: SPEC,
      missing: [],
      filled: ['Performance'],
      empty: ['Security'],
      placeholders: [],
    };

    // ACT
    const audit = auditNfrItems({ [SPEC]: spec }, ['Security', 'Performance']);

    // ASSERT
    expect(audit).toEqual(expected);
  });
});
