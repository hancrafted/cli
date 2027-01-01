import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { planPacks } from './pack-plan.impure.ts';

const ROOT = 'packages/adr/packs';

const markdown = (id: string, title: string, paths: string): string =>
  `---\ntype: adr\nid: ${id}\ntitle: '${title}'\npaths: ${paths}\n---\n\n# ${title}\n`;

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    { id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001'] },
    { id: 'hmod', label: 'Module ADRs', optional: true, adrs: ['HMOD-001'] },
  ],
  history: ['HADR-001-content', 'HMOD-001-layout'],
  supportingFiles: [],
  seededFiles: ['rules.d.ts'],
};

const PACKS = {
  [`${ROOT}/packs.json`]: JSON.stringify(MANIFEST),
  [`${ROOT}/rules.d.ts`]: 'declare const rules: 1;\n',
  [`${ROOT}/adrs/HADR-001-content.md`]: markdown('HADR-001', 'Content', "['.archgate/adrs/*.md']"),
  [`${ROOT}/adrs/HMOD-001-layout.md`]: markdown('HMOD-001', 'Layout', "['src/**']"),
};

describe('success cases', () => {
  describe('planPacks', () => {
    it('selects the required packs and offers the optional ones', () => {
      // ARRANGE
      const { assets } = memoryPorts({ assets: PACKS });
      // ACT
      const plan = planPacks(assets, []);
      // ASSERT
      expect(plan.selected.map((pack) => pack.id)).toEqual(['core']);
      expect(plan.optional.map((pack) => pack.id)).toEqual(['hmod']);
      expect(plan.adrs.map((adr) => adr.id)).toEqual(['HADR-001']);
    });

    it('adds the ADRs of a chosen optional pack, in manifest order', () => {
      // ARRANGE
      const { assets } = memoryPorts({ assets: PACKS });
      // ACT
      const plan = planPacks(assets, ['hmod']);
      // ASSERT
      expect(plan.adrs.map((adr) => adr.id)).toEqual(['HADR-001', 'HMOD-001']);
      expect(plan.desired.domains).toEqual({ 'harness-adr': 'HADR', 'harness-module': 'HMOD' });
    });

    it('retires the ADRs of an optional pack that nobody chose, and only then', () => {
      // ARRANGE
      const { assets } = memoryPorts({ assets: PACKS });
      // ACT
      const unchosen = planPacks(assets, []).desired.retire.stems;
      const chosen = planPacks(assets, ['hmod']).desired.retire.stems;
      // ASSERT
      expect(unchosen).toEqual(['HMOD-001-layout']);
      expect(chosen).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('planPacks', () => {
    it('refuses an optional pack the manifest does not list', () => {
      // ARRANGE
      const { assets } = memoryPorts({ assets: PACKS });
      // ACT
      const plan = () => planPacks(assets, ['nope']);
      // ASSERT
      expect(plan).toThrow('unknown optional ADR pack "nope"');
    });
  });
});

describe('edge cases', () => {
  describe('planPacks', () => {
    it('plans the scoped ADRs as links and keeps an unscoped one out of them', () => {
      // ARRANGE
      const { assets } = memoryPorts({ assets: PACKS });
      // ACT
      const { desired } = planPacks(assets, []);
      // ASSERT
      expect(desired.links.map((link) => link.path)).toEqual(['.claude/rules/hadr-001-content.md']);
      expect(desired.files.map((file) => file.path)).toEqual(['.archgate/adrs/HADR-001-content.md']);
      expect(desired.seeds.map((file) => file.path)).toEqual(['.archgate/rules.d.ts']);
    });
  });
});
