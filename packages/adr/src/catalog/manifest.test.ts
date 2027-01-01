import { describe, expect, it } from 'vitest';

import { domainsOf, parseManifest, selectPacks } from './manifest.pure.ts';

const valid = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    {
      id: 'core',
      label: 'Core',
      optional: false,
      adrs: ['HADR-001', 'HADR-002'],
      lintRules: { 'no-comments': 'HADR-001' },
    },
    { id: 'hmod', label: 'Modules', optional: true, adrs: ['HMOD-001'], lintRules: {} },
  ],
  history: ['GEN-001-adr', 'HADR-001-content', 'HADR-002-plain', 'HMOD-001-layout'],
  retiredRules: { 'HMOD-001-layout.rules.ts': ['0a'] },
  supportingFiles: ['rule-context.testing.ts'],
  seededFiles: ['rules.d.ts'],
};

describe('success cases', () => {
  describe('parseManifest', () => {
    it('accepts a well-formed manifest', () => {
      // ARRANGE
      const raw = valid;
      // ACT
      const actual = parseManifest(raw);
      // ASSERT
      expect(actual).toEqual(valid);
    });
  });

  describe('selectPacks and domainsOf', () => {
    const manifest = parseManifest(valid);

    it('adds a chosen optional pack and registers its domain', () => {
      // ARRANGE
      const chosen = ['hmod'];
      // ACT
      const selection = selectPacks(manifest, chosen);
      // ASSERT
      expect(selection.kind === 'selected' && selection.packs.map((pack) => pack.id)).toEqual(['core', 'hmod']);
      expect(selection.kind === 'selected' && domainsOf(manifest, selection.packs)).toEqual(valid.domains);
    });

    it('leaves an optional pack and its domain out when nobody chose it', () => {
      // ARRANGE
      const chosen: string[] = [];
      // ACT
      const selection = selectPacks(manifest, chosen);
      // ASSERT
      expect(selection.kind === 'selected' && selection.packs.map((pack) => pack.id)).toEqual(['core']);
      expect(selection.kind === 'selected' && domainsOf(manifest, selection.packs)).toEqual({
        'harness-adr': 'HADR',
      });
    });
  });
});

describe('failure cases', () => {
  describe('parseManifest', () => {
    it.each([
      ['a non-object', 'text', /expected a JSON object/],
      ['no packs', { ...valid, packs: [] }, /"packs" must be a non-empty list/],
      ['an unknown pack id', { ...valid, packs: [{ ...valid.packs[0], id: 'extra' }] }, /every pack needs an "id"/],
      [
        'a pack without a label',
        { ...valid, packs: [{ ...valid.packs[0], label: 7 }] },
        /needs "label" and "optional"/,
      ],
      [
        'an ADR outside the reserved domains',
        { ...valid, packs: [{ ...valid.packs[0], adrs: ['ARCH-001'] }] },
        /not in a reserved domain/,
      ],
      [
        'an ADR listed in two packs',
        { ...valid, packs: [valid.packs[0], { ...valid.packs[1], adrs: ['HADR-001'] }] },
        /ADR "HADR-001" is listed twice/,
      ],
      [
        'lint rules without their ADR',
        { ...valid, packs: [{ ...valid.packs[0], lintRules: ['no-comments'] }] },
        /pack "core" needs "lintRules" to map each rule name to an ADR of the pack/,
      ],
      [
        'a lint rule of an ADR that the pack does not hold',
        { ...valid, packs: [{ ...valid.packs[0], lintRules: { 'no-comments': 'HMOD-001' } }] },
        /pack "core" needs "lintRules" to map each rule name to an ADR of the pack/,
      ],
      ['a history that is not strings', { ...valid, history: [1] }, /"history" must list every ADR stem/],
      ['no history', { ...valid, history: undefined }, /"history" must list every ADR stem/],
      ['retired rules without digests', { ...valid, retiredRules: ['HMOD-001-layout'] }, /"retiredRules" must map/],
      ['a retired rule with an empty list', { ...valid, retiredRules: { a: [] } }, /"retiredRules" must map/],
      ['seeded files that are not strings', { ...valid, seededFiles: [1] }, /"seededFiles" must be a list of paths/],
      ['a history stem listed twice', { ...valid, history: ['GEN-001-adr', 'GEN-001-adr'] }, /listed twice/],
    ])('rejects %s', (_name, raw, message) => {
      // ARRANGE
      const parse = () => parseManifest(raw);
      // ACT
      // ASSERT
      expect(parse).toThrow(message);
    });
  });

  describe('selectPacks', () => {
    it('rejects an unknown pack and a required pack named as optional, once each', () => {
      // ARRANGE
      const manifest = parseManifest(valid);
      const chosen = ['nope', 'core', 'nope'];
      // ACT
      const selection = selectPacks(manifest, chosen);
      // ASSERT
      expect(selection).toEqual({ kind: 'unknown', ids: ['nope'], required: ['core'] });
    });
  });
});

describe('edge cases', () => {
  describe('parseManifest', () => {
    it('reads a manifest with no seededFiles and no retiredRules as seeding and retiring nothing', () => {
      // ARRANGE
      const raw = { ...valid, seededFiles: undefined, retiredRules: undefined };
      // ACT
      const { seededFiles, retiredRules } = parseManifest(raw);
      // ASSERT
      expect([seededFiles, retiredRules]).toEqual([[], {}]);
    });

    it('reads a pack with no lintRules as switching no rule on', () => {
      // ARRANGE
      const raw = { ...valid, packs: [{ ...valid.packs[0], lintRules: undefined }] };
      // ACT
      const actual = parseManifest(raw).packs[0].lintRules;
      // ASSERT
      expect(actual).toEqual({});
    });

    it('accepts an empty history', () => {
      // ARRANGE
      const raw = { ...valid, history: [] };
      // ACT
      const actual = parseManifest(raw).history;
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
