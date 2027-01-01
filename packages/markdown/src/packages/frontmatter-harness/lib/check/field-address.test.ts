import { describe, expect, it } from 'vitest';

import { resolveAddress } from './field-address.pure';

describe('success cases', () => {
  describe('field addressing', () => {
    it('finds a top-level key', () => {
      // ARRANGE
      const data = { type: 'research', description: 'A note' };
      const expected = { kind: 'sites', sites: [{ field: 'type', present: true, value: 'research' }] };
      // ACT
      const actual = resolveAddress('type', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('finds a key inside a mapping', () => {
      // ARRANGE
      const data = { generated: { by: 'claude-opus/5', at: '2026-08-25T09:00:00Z' } };
      const expected = { kind: 'sites', sites: [{ field: 'generated.by', present: true, value: 'claude-opus/5' }] };
      // ACT
      const actual = resolveAddress('generated.by', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reaches every entry of a list, carrying the index in the address', () => {
      // ARRANGE
      const data = { sources: [{ resource: 'docs/a.md' }, { resource: 'has a space' }] };
      const expected = {
        kind: 'sites',
        sites: [
          { field: 'sources[0].resource', present: true, value: 'docs/a.md' },
          { field: 'sources[1].resource', present: true, value: 'has a space' },
        ],
      };
      // ACT
      const actual = resolveAddress('sources[].resource', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('field addressing', () => {
    it('reports a top-level key that was never written as absent', () => {
      // ARRANGE
      const data = { title: 'No type here' };
      const expected = { kind: 'sites', sites: [{ field: 'type', present: false, value: undefined }] };
      // ACT
      const actual = resolveAddress('type', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an entry address over a non-list as a shape mismatch', () => {
      // ARRANGE
      const data = { sources: 'text' };
      const expected = { kind: 'shape-mismatch' };
      // ACT
      const actual = resolveAddress('sources[].id', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a mapping address over a scalar as a shape mismatch', () => {
      // ARRANGE
      const data = { generated: 'claude-opus/5' };
      const expected = { kind: 'shape-mismatch' };
      // ACT
      const actual = resolveAddress('generated.by', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('field addressing', () => {
    it('makes a per-entry constraint vacuous when the list is absent', () => {
      // ARRANGE
      const data = { type: 'research' };
      const expected = { kind: 'vacuous' };
      // ACT
      const actual = resolveAddress('sources[].id', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reaches no site at all in an empty list', () => {
      // ARRANGE
      const data = { sources: [] };
      const expected = { kind: 'sites', sites: [] };
      // ACT
      const actual = resolveAddress('sources[].id', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('treats a written-and-blank container as absent rather than misshapen', () => {
      // ARRANGE
      const data = { generated: null };
      const expected = { kind: 'sites', sites: [{ field: 'generated.by', present: false, value: undefined }] };
      // ACT
      const actual = resolveAddress('generated.by', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a key missing from a mapping that does exist as absent', () => {
      // ARRANGE
      const data = { generated: { at: '2026-08-25T09:00:00Z' } };
      const expected = { kind: 'sites', sites: [{ field: 'generated.by', present: false, value: undefined }] };
      // ACT
      const actual = resolveAddress('generated.by', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('keeps a written-and-blank leaf present, holding null', () => {
      // ARRANGE
      const data = { type: null };
      const expected = { kind: 'sites', sites: [{ field: 'type', present: true, value: null }] };
      // ACT
      const actual = resolveAddress('type', data);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
