import { describe, expect, it } from 'vitest';

import { holdsPackSources } from './pack-sources.pure.ts';

describe('success cases', () => {
  describe('holdsPackSources', () => {
    it('answers yes for a repo that tracks the reserved path packages/adr/packs/packs.json', () => {
      // ARRANGE
      const tracked = [
        'package.json',
        'packages/adr/packs/packs.json',
        'packages/adr/packs/adrs/HADR-001-adr-content.md',
      ];
      // ACT
      const holds = holdsPackSources(tracked);
      // ASSERT
      expect(holds).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('holdsPackSources', () => {
    it('answers no for an adopter that tracks only the synced copies', () => {
      // ARRANGE
      const tracked = [
        'package.json',
        '.archgate/adrs/HADR-001-adr-content.md',
        '.claude/rules/hadr-001-adr-content.md',
      ];
      // ACT
      const holds = holdsPackSources(tracked);
      // ASSERT
      expect(holds).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('holdsPackSources', () => {
    it.each([
      ['no tracked file', []],
      ['the catalog below another folder', ['vendor/packages/adr/packs/packs.json']],
      ['a file that only starts like the catalog', ['packages/adr/packs/packs.json.bak']],
      ['pack ADRs without the catalog', ['packages/adr/packs/adrs/HADR-001-adr-content.md']],
    ] as const)('answers no for %s', (_name, tracked) => {
      // ARRANGE
      const expected = false;
      // ACT
      const holds = holdsPackSources(tracked);
      // ASSERT
      expect(holds).toBe(expected);
    });

    it('answers yes for any repo that tracks the reserved path, whatever the file holds', () => {
      // ARRANGE
      const trackedByAnAdopter = [
        'package.json',
        'packages/adr/packs/packs.json',
        '.archgate/adrs/HADR-001-adr-content.md',
      ];
      // ACT
      const holds = holdsPackSources(trackedByAnAdopter);
      // ASSERT
      expect(holds).toBe(true);
    });
  });
});
