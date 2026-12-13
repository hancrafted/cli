import { describe, expect, it } from 'vitest';
import {
  adrMembers,
  describeAdr,
  frontmatterValue,
  retiredStems,
  unlistedFiles,
  unrecordedStems,
} from './adr-files.pure.ts';
import type { CatalogAdr, Pack } from './catalog.types.ts';

const pack: Pack = { id: 'core', label: 'Core', optional: false, adrs: ['HADR-001'] };
const rulesPair = ['HADR-001-adr-content.rules.ts', 'HADR-001-adr-content.rules.test.ts'];
const listing = ['HADR-001-adr-content.md', ...rulesPair, 'HADR-0010-other.md', 'HCODE-001-toolchain.md'];

const document = (frontmatter: string): string => `---\n${frontmatter}\n---\n\n# Title\n`;

describe('success cases', () => {
  describe('adrMembers', () => {
    it('answers the .md and the rules pair, and does not confuse HADR-001 with HADR-0010', () => {
      // ARRANGE
      const expected = { kind: 'members', files: ['HADR-001-adr-content.md', ...rulesPair] };
      // ACT
      const actual = adrMembers('HADR-001', listing);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('answers only the .md for an ADR without rules', () => {
      // ARRANGE
      const expected = { kind: 'members', files: ['HCODE-001-toolchain.md'] };
      // ACT
      const actual = adrMembers('HCODE-001', listing);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('describeAdr', () => {
    it('reads the title, the folder-relative files and whether paths: scopes the ADR', () => {
      // ARRANGE
      const markdown = document("title: 'ADR Content'\npaths: ['.archgate/adrs/*.md']");
      const members = ['HADR-001-adr-content.md', 'HADR-001-adr-content.rules.ts'];
      const expected: CatalogAdr = {
        id: 'HADR-001',
        title: 'ADR Content',
        pack: 'core',
        doc: 'HADR-001-adr-content.md',
        files: ['adrs/HADR-001-adr-content.md', 'adrs/HADR-001-adr-content.rules.ts'],
        scoped: true,
      };
      // ACT
      const actual = describeAdr({ id: 'HADR-001', pack, members }, markdown);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('unlistedFiles', () => {
    it('names the files in the folder that no ADR owns', () => {
      // ARRANGE
      const owned = [
        describeAdr({ id: 'HADR-001', pack, members: listing.slice(0, 3) }, document('title: T\npaths: []')),
      ];
      // ACT
      const actual = unlistedFiles(listing, owned);
      // ASSERT
      expect(actual).toEqual(['HADR-0010-other.md', 'HCODE-001-toolchain.md']);
    });
  });
});

describe('failure cases', () => {
  describe('unrecordedStems', () => {
    it('names a shipped stem that the history does not list', () => {
      // ARRANGE
      const shipped = [
        describeAdr({ id: 'HADR-001', pack, members: ['HADR-001-adr-content.md'] }, document('title: T')),
        describeAdr({ id: 'HADR-002', pack, members: ['HADR-002-layout.md'] }, document('title: T')),
      ];
      const history = ['GEN-001-adr', 'HADR-002-layout'];
      // ACT
      const actual = unrecordedStems(history, shipped);
      // ASSERT
      expect(actual).toEqual(['HADR-001-adr-content']);
    });
  });

  describe('retiredStems', () => {
    it('retires only the history stems that no pack ships now', () => {
      // ARRANGE
      const shipped = [
        describeAdr({ id: 'HADR-001', pack, members: ['HADR-001-adr-content.md'] }, document('title: T')),
      ];
      const history = ['GEN-001-adr', 'HADR-001-old-name', 'HADR-001-adr-content'];
      // ACT
      const actual = retiredStems(history, shipped);
      // ASSERT
      expect(actual).toEqual(['GEN-001-adr', 'HADR-001-old-name']);
    });
  });

  describe('adrMembers', () => {
    it('breaks on a missing .md', () => {
      // ARRANGE
      const files = rulesPair;
      // ACT
      const actual = adrMembers('HADR-001', files);
      // ASSERT
      expect(actual.kind).toBe('broken');
    });

    it('breaks on a rules file without its test, naming the ADR', () => {
      // ARRANGE
      const files = ['HADR-001-adr-content.md', 'HADR-001-adr-content.rules.ts'];
      // ACT
      const actual = adrMembers('HADR-001', files);
      // ASSERT
      expect(actual).toMatchObject({ kind: 'broken', reason: expect.stringContaining('HADR-001') });
    });
  });
});

describe('edge cases', () => {
  describe('frontmatterValue', () => {
    it('strips the quotes of a double-quoted value', () => {
      // ARRANGE
      const markdown = document('title: "Quoted"');
      // ACT
      const actual = frontmatterValue(markdown, 'title');
      // ASSERT
      expect(actual).toBe('Quoted');
    });

    it('answers an empty string for an absent key', () => {
      // ARRANGE
      const markdown = document('title: T');
      // ACT
      const actual = frontmatterValue(markdown, 'paths');
      // ASSERT
      expect(actual).toBe('');
    });
  });

  describe('describeAdr', () => {
    it.each(['paths: []', 'paths: [ ]', 'paths:'])('does not scope an ADR with %j', (paths) => {
      // ARRANGE
      const markdown = document(`title: T\n${paths}`);
      // ACT
      const actual = describeAdr({ id: 'HADR-001', pack, members: ['HADR-001-adr-content.md'] }, markdown);
      // ASSERT
      expect(actual.scoped).toBe(false);
    });
  });
});
