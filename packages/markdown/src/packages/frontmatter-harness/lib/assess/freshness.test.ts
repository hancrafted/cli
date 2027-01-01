import { describe, expect, it } from 'vitest';

import { freshnessOf } from './freshness.pure';

const NOW = '2026-12-01T00:00:00Z';

function documentClaiming(staleAfter: string): string {
  return `---\ntitle: YAML\nstale_after: ${staleAfter}\n---\n\nBody.\n`;
}

describe('success cases', () => {
  describe('freshnessOf', () => {
    it('reports a claim that has run out as stale, with what it read', () => {
      // ARRANGE
      const expired = '2026-11-24T00:00:00Z';
      const expected = { state: 'stale', evidence: { field: 'stale_after', value: expired } };
      // ACT
      const actual = freshnessOf(documentClaiming(expired), NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a claim that still holds as fresh, with what it read', () => {
      // ARRANGE
      const holding = '2027-01-01T00:00:00Z';
      const expected = { state: 'fresh', evidence: { field: 'stale_after', value: holding } };
      // ACT
      const actual = freshnessOf(documentClaiming(holding), NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('freshnessOf', () => {
    it('reports a governed file that made no claim as unassessable, never as fresh', () => {
      // ARRANGE
      const silent = '---\ntitle: YAML\n---\n\nBody.\n';
      const expected = { state: 'unassessable' };
      // ACT
      const actual = freshnessOf(silent, NOW);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports every other way a file declines to answer as unassessable', () => {
      // ARRANGE
      const declining = [
        'Just prose.\n',
        '---\ntitle: YAML\n',
        documentClaiming(''),
        '---\nstale_after: [2026-11-24T00:00:00Z]\n---\n',
        documentClaiming('whenever'),
      ];
      const expected = [
        { state: 'unassessable' },
        { state: 'unassessable' },
        { state: 'unassessable' },
        { state: 'unassessable' },
        { state: 'unassessable' },
      ];
      // ACT
      const actual = declining.map((text) => freshnessOf(text, NOW));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('freshnessOf', () => {
    it('treats the boundary instant as stale, because the date names the expiry', () => {
      // ARRANGE
      const expected = 'stale';
      // ACT
      const actual = freshnessOf(documentClaiming(NOW), NOW).state;
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('compares instants rather than strings, so offsets cannot invert the answer', () => {
      // ARRANGE
      const offsetClaim = '2026-12-01T01:00:00+02:00';
      const expected = 'stale';
      // ACT
      const actual = freshnessOf(documentClaiming(offsetClaim), NOW).state;
      // ASSERT
      expect(actual).toBe(expected);
    });
  });
});
