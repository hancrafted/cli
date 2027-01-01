import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { readCatalog } from './catalog.impure.ts';

const ROOT = 'packages/adr/packs';

const assetsWith = (retiredRules: readonly string[]) =>
  memoryPorts({
    assets: {
      [`${ROOT}/packs.json`]: JSON.stringify({
        domains: { 'harness-adr': 'HADR' },
        packs: [{ id: 'core', label: 'Core', optional: false, adrs: ['HADR-001', 'HADR-002'] }],
        history: ['HADR-001-content', 'HADR-002-plain'],
        retiredRules,
        supportingFiles: [],
      }),
      [`${ROOT}/adrs/HADR-001-content.md`]: '',
      [`${ROOT}/adrs/HADR-001-content.rules.ts`]: '',
      [`${ROOT}/adrs/HADR-001-content.rules.test.ts`]: '',
      [`${ROOT}/adrs/HADR-002-plain.md`]: '',
    },
  }).assets;

describe('success cases', () => {
  it('reads packs whose retired rules no pack ships', () => {
    // ARRANGE
    const assets = assetsWith(['HADR-002-plain']);
    // ACT
    const actual = readCatalog(assets).manifest.retiredRules;
    // ASSERT
    expect(actual).toEqual(['HADR-002-plain']);
  });
});

describe('failure cases', () => {
  it('refuses a retired rule that a pack still ships, because the sync would delete what it writes', () => {
    // ARRANGE
    const assets = assetsWith(['HADR-001-content', 'HADR-002-plain']);
    // ACT
    const read = () => readCatalog(assets);
    // ASSERT
    expect(read).toThrow('packs.json: "retiredRules" lists the shipped rules of HADR-001-content');
  });
});

describe('edge cases', () => {
  it('reads packs that retire no rule', () => {
    // ARRANGE
    const assets = assetsWith([]);
    // ACT
    const actual = readCatalog(assets).adrs.map(({ id }) => id);
    // ASSERT
    expect(actual).toEqual(['HADR-001', 'HADR-002']);
  });
});
