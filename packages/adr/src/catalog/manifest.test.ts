import { describe, expect, it } from 'vitest';
import { domainsOf, parseManifest, selectPacks } from './manifest.pure.ts';

const valid = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    { id: 'core', label: 'Core', optional: false, adrs: ['HADR-001', 'HADR-002'] },
    { id: 'hmod', label: 'Modules', optional: true, adrs: ['HMOD-001'] },
  ],
  retired: ['GEN-001-adr'],
  projectOwned: ['HADR-009'],
  supportingFiles: ['rules.d.ts'],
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
      ['a retired list that is not strings', { ...valid, retired: [1] }, /"retired" must be a list/],
      ['no projectOwned', { ...valid, projectOwned: undefined }, /"projectOwned" must be a list/],
      ['a projectOwned id the pack ships', { ...valid, projectOwned: ['HADR-001'] }, /both shipped in a pack and/],
      ['a projectOwned id outside the reserved domains', { ...valid, projectOwned: ['ARCH-001'] }, /reserved domain/],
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
      expect(selection).toEqual({ kind: 'unknown', ids: ['nope', 'core'] });
    });
  });
});

describe('edge cases', () => {
  describe('parseManifest', () => {
    it('accepts an empty projectOwned list', () => {
      // ARRANGE
      const raw = { ...valid, projectOwned: [] };
      // ACT
      const actual = parseManifest(raw).projectOwned;
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
