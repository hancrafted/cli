import { describe, expect, it } from 'vitest';

import { describeDrift, embeddedIds, GENERATED_FILE, listAssets, renderEmbedded } from './embedded-table.ts';

const IDS = ['packages/adr/packs/adrs/HADR-001-a.md', 'packages/adr/packs/packs.json'];

describe('success cases', () => {
  describe('renderEmbedded', () => {
    it('imports every asset as a file and keys the table by its repo path', () => {
      // ARRANGE
      const expected = [
        "import asset0 from '../../adr/packs/adrs/HADR-001-a.md' with { type: 'file' };",
        "import asset1 from '../../adr/packs/packs.json' with { type: 'file' };",
        "  'packages/adr/packs/adrs/HADR-001-a.md': asset0,",
        "  'packages/adr/packs/packs.json': asset1,",
      ];
      // ACT
      const actual = renderEmbedded(IDS).split('\n');
      // ASSERT
      expect(actual).toEqual(expect.arrayContaining(expected));
    });

    it('reads its own table back', () => {
      // ARRANGE
      const generated = renderEmbedded(IDS);
      // ACT
      const actual = embeddedIds(generated);
      // ASSERT
      expect(actual).toEqual(IDS);
    });
  });

  describe('describeDrift', () => {
    it('answers nothing for a table that lists exactly the assets on disk', () => {
      // ARRANGE
      const generated = renderEmbedded(IDS);
      // ACT
      const actual = describeDrift(generated, IDS);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('listAssets', () => {
    it('leaves out the ADRs of an unreleased pack, so the binary has none to deliver', () => {
      // ARRANGE
      const root = process.cwd();
      // ACT
      const actual = listAssets(root);
      // ASSERT
      expect(actual).toContain('packages/adr/packs/adrs/HADR-001-adr-content.md');
      expect(actual.filter((id) => id.includes('HDOC'))).toEqual([]);
    });
  });

  describe('describeDrift', () => {
    it('names an asset on disk that the table lacks', () => {
      // ARRANGE
      const generated = renderEmbedded(IDS);
      const added = [...IDS, 'packages/adr/packs/HCODE-007-x.md'];
      // ACT
      const actual = describeDrift(generated, added);
      // ASSERT
      expect(actual).toEqual(['not in the table: packages/adr/packs/HCODE-007-x.md']);
    });

    it('names an asset in the table that is gone from disk or is now held back', () => {
      // ARRANGE
      const generated = renderEmbedded(IDS);
      // ACT
      const actual = describeDrift(generated, IDS.slice(0, 1));
      // ASSERT
      expect(actual).toEqual([`not to embed: ${IDS[1]}`]);
    });

    it('names the missing file when there is no table at all', () => {
      // ARRANGE
      const missing = undefined;
      // ACT
      const actual = describeDrift(missing, IDS);
      // ASSERT
      expect(actual).toEqual([`${GENERATED_FILE} does not exist`]);
    });
  });
});

describe('edge cases', () => {
  describe('renderEmbedded', () => {
    it('renders an empty table for no assets', () => {
      // ARRANGE
      const none: string[] = [];
      // ACT
      const actual = renderEmbedded(none);
      // ASSERT
      expect(actual).toContain('export const EMBEDDED: Readonly<Record<string, string>> = {\n};');
    });

    it('renders the same text for the same assets', () => {
      // ARRANGE
      const ids = IDS;
      // ACT
      const actual = [renderEmbedded(ids), renderEmbedded(ids)];
      // ASSERT
      expect(actual[0]).toBe(actual[1]);
    });
  });
});
