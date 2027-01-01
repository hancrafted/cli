import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { readCatalog } from './catalog.impure.ts';

const ROOT = 'packages/adr/packs';

const assetsWith = (retiredRules: Readonly<Record<string, readonly string[]>>) =>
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
    const assets = assetsWith({ 'HADR-002-plain.rules.ts': ['0a'] });
    // ACT
    const actual = readCatalog(assets).manifest.retiredRules;
    // ASSERT
    expect(actual).toEqual({ 'HADR-002-plain.rules.ts': ['0a'] });
  });
});

describe('failure cases', () => {
  it('refuses a retired rule that a pack still ships, because the sync would delete what it writes', () => {
    // ARRANGE
    const assets = assetsWith({ 'HADR-001-content.rules.ts': ['0a'], 'HADR-002-plain.rules.ts': ['0a'] });
    // ACT
    const read = () => readCatalog(assets);
    // ASSERT
    expect(read).toThrow('packs.json: "retiredRules" lists the shipped file HADR-001-content.rules.ts');
  });

  it.each(['ARCH-099-local.rules.ts', 'HADR-003-ours.rules.ts', 'HADR-002-plain.md'])(
    'refuses the retired rule %s, because the sync would delete a file of the project',
    (file) => {
      // ARRANGE
      const assets = assetsWith({ [file]: ['0a'] });
      // ACT
      const read = () => readCatalog(assets);
      // ASSERT
      expect(read).toThrow(`packs.json: "retiredRules" lists ${file}, which no pack has shipped as a rule`);
    },
  );
});

describe('edge cases', () => {
  it('reads packs that retire no rule', () => {
    // ARRANGE
    const assets = assetsWith({});
    // ACT
    const actual = readCatalog(assets).adrs.map(({ id }) => id);
    // ASSERT
    expect(actual).toEqual(['HADR-001', 'HADR-002']);
  });
});
