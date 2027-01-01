import { describe, expect, it } from 'vitest';

import { ManifestAheadError, parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Digest, PartKey } from './part.types.ts';

const BINARY = '0.2.0';

const key = (text: string): PartKey => text as PartKey;
const hash = (digit: string): Digest => `sha256:${digit.repeat(64)}` as Digest;

const manifest: Manifest = {
  schema: 1,
  writer: '0.2.0',
  parts: {
    [key('file:ci.yml')]: { policy: 'tool', digest: hash('a') },
    [key('file:.nvmrc')]: { policy: 'seed', digest: hash('b') },
    [key('skill:drive')]: { policy: 'tool', digest: hash('c') },
    [key('file:keep.md')]: { policy: 'kept' },
  },
};

const shuffled: Manifest = {
  schema: 1,
  writer: '0.2.0',
  parts: {
    [key('file:keep.md')]: { policy: 'kept' },
    [key('skill:drive')]: { digest: hash('c'), policy: 'tool' },
    [key('file:.nvmrc')]: { digest: hash('b'), policy: 'seed' },
    [key('file:ci.yml')]: { digest: hash('a'), policy: 'tool' },
  },
};

describe('success cases', () => {
  describe('the labels digest', () => {
    it('is read back and written back', () => {
      // ARRANGE
      const labelled: Manifest = { ...manifest, labels: hash('e') };
      // ACT
      const parsed = parseManifest(serializeManifest(labelled), BINARY);
      // ASSERT
      expect(parsed.labels).toBe(hash('e'));
      expect(serializeManifest(parsed)).toBe(serializeManifest(labelled));
    });

    it('reads back and writes back labels that gh has not created yet', () => {
      // ARRANGE
      const pending: Manifest = { ...manifest, labels: { pending: hash('e') } };
      // ACT
      const parsed = parseManifest(serializeManifest(pending), BINARY);
      // ASSERT
      expect(parsed.labels).toEqual({ pending: hash('e') });
      expect(serializeManifest(parsed)).toBe(serializeManifest(pending));
    });

    it('is absent from a manifest that records none', () => {
      // ARRANGE
      // ACT
      const text = serializeManifest(manifest);
      // ASSERT
      expect(text).not.toContain('labels');
    });

    it('is refused when it is not a sha256 digest', () => {
      // ARRANGE
      const text = JSON.stringify({ schema: 1, writer: '0.2.0', parts: {}, labels: 'nope' });
      // ACT
      const parse = (): unknown => parseManifest(text, BINARY);
      // ASSERT
      expect(parse).toThrow(/labels: labels is not a sha256 digest/);
    });
  });

  describe('serializeManifest', () => {
    it('lists part keys in sorted order', () => {
      // ARRANGE
      const expected = ['file:.nvmrc', 'file:ci.yml', 'file:keep.md', 'skill:drive'];
      // ACT
      const actual = Object.keys((JSON.parse(serializeManifest(manifest)) as Manifest).parts);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('writes the same bytes whatever order the parts and fields arrive in', () => {
      // ARRANGE
      const reordered = shuffled;
      // ACT
      const actual = serializeManifest(reordered);
      // ASSERT
      expect(actual).toBe(serializeManifest(manifest));
    });

    it('writes only schema, writer and parts, with no timestamp', () => {
      // ARRANGE
      const expected = ['parts', 'schema', 'writer'];
      // ACT
      const actual = Object.keys(JSON.parse(serializeManifest(manifest)) as object).sort();
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('ends with one newline and indents by two spaces', () => {
      // ARRANGE
      const lead = '{\n  "parts": {\n    "file:.nvmrc": {';
      // ACT
      const actual = serializeManifest(manifest);
      // ASSERT
      expect(actual.startsWith(lead)).toBe(true);
      expect(actual.endsWith('}\n')).toBe(true);
    });
  });

  describe('parseManifest', () => {
    it('reads back what serializeManifest wrote', () => {
      // ARRANGE
      const text = serializeManifest(manifest);
      // ACT
      const actual = parseManifest(text, BINARY);
      // ASSERT
      expect(actual).toEqual(manifest);
    });

    it('is byte-stable through parse and serialise', () => {
      // ARRANGE
      const text = serializeManifest(manifest);
      // ACT
      const actual = serializeManifest(parseManifest(text, BINARY));
      // ASSERT
      expect(actual).toBe(text);
    });
  });
});

describe('failure cases', () => {
  describe('parseManifest', () => {
    it.each([
      ['not json', '{'],
      ['an array', '[]'],
      ['no schema', JSON.stringify({ writer: '0.2.0', parts: {} })],
      ['a newer schema', JSON.stringify({ schema: 2, writer: '0.2.0', parts: {} })],
      ['a non-version writer', JSON.stringify({ schema: 1, writer: 'latest', parts: {} })],
      ['no parts', JSON.stringify({ schema: 1, writer: '0.2.0' })],
      ['an unknown top-level key', JSON.stringify({ schema: 1, writer: '0.2.0', parts: {}, writtenAt: 'now' })],
      [
        'an unknown policy',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: { 'file:a': { policy: 'owned', digest: hash('a') } } }),
      ],
      [
        'a comment style on a part that is not a block',
        JSON.stringify({
          schema: 1,
          writer: '0.2.0',
          parts: { 'file:a': { policy: 'tool', digest: hash('a'), comment: 'html' } },
        }),
      ],
      [
        'an unknown comment style',
        JSON.stringify({
          schema: 1,
          writer: '0.2.0',
          parts: { 'block:a.md#x': { policy: 'tool', digest: hash('a'), comment: 'slash' } },
        }),
      ],
      [
        'a malformed digest',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: { 'file:a': { policy: 'tool', digest: 'sha256:xyz' } } }),
      ],
      [
        'a tool part with no digest',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: { 'file:a': { policy: 'tool' } } }),
      ],
      [
        'a kept part with a digest',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: { 'file:a': { policy: 'kept', digest: hash('a') } } }),
      ],
      [
        'a part key with no kind',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: { 'a.txt': { policy: 'kept' } } }),
      ],
      [
        'a tree on a skill part',
        JSON.stringify({
          schema: 1,
          writer: '0.2.0',
          parts: { 'skill:a': { policy: 'tool', digest: hash('a'), tree: hash('b') } },
        }),
      ],
      ['pending labels with no digest', JSON.stringify({ schema: 1, writer: '0.2.0', parts: {}, labels: {} })],
      [
        'pending labels with an unknown field',
        JSON.stringify({ schema: 1, writer: '0.2.0', parts: {}, labels: { pending: hash('a'), at: 1 } }),
      ],
    ])('rejects %s', (_name, text) => {
      // ARRANGE
      const message = /manifest/;
      // ACT
      const attempt = () => parseManifest(text, BINARY);
      // ASSERT
      expect(attempt).toThrow(message);
    });

    it('rejects an unknown field on a part entry', () => {
      // ARRANGE
      const text = JSON.stringify({
        schema: 1,
        writer: '0.2.0',
        parts: { 'file:a': { policy: 'tool', digest: hash('a'), label: 'x' } },
      });
      // ACT
      const attempt = () => parseManifest(text, BINARY);
      // ASSERT
      expect(attempt).toThrow(/file:a: unknown field label/);
    });

    it.each([
      ['an older one', 0, '0.2.0'],
      ['a newer one', 2, '0.2.0'],
      ['a newer one that a newer hancrafted wrote', 2, '0.9.0'],
      ['none', undefined, '0.2.0'],
    ])(
      'names a fresh setup, and only the manifest to set aside, for a schema it does not know: %s',
      (_name, schema, writer) => {
        // ARRANGE
        const text = JSON.stringify({ schema, writer, parts: {} });
        const advice =
          'For a fresh setup, copy the skills you edited out of .agents/skills, set aside only .hancrafted/manifest.json, commit and run `hancrafted init`.';
        // ACT
        const attempt = () => parseManifest(text, BINARY);
        // ASSERT
        expect(attempt).toThrow(advice);
      },
    );

    it('names the fresh setup also when the unknown schema comes with an unknown field', () => {
      // ARRANGE
      const text = JSON.stringify({ schema: 2, writer: '0.2.0', parts: {}, writtenAt: 'now' });
      // ACT
      const attempt = () => parseManifest(text, BINARY);
      // ASSERT
      expect(attempt).toThrow(/schema is not 1.*fresh setup/);
    });

    it.each([
      ['an unknown top-level field', { schema: 1, writer: '0.9.0', parts: {}, labels: 'x' }],
      ['a newer schema', { schema: 2, writer: '0.9.0', parts: {} }],
      ['an unknown policy', { schema: 1, writer: '0.9.0', parts: { 'file:a': { policy: 'pinned' } } }],
    ])('reports a repo ahead of the binary before it reads %s', (_name, raw) => {
      // ARRANGE
      const text = JSON.stringify(raw);
      // ACT
      const attempt = () => parseManifest(text, BINARY);
      // ASSERT
      expect(attempt).toThrow(ManifestAheadError);
      expect(attempt).toThrow(/last updated by hancrafted 0\.9\.0; this binary is 0\.2\.0/);
    });
  });
});

describe('edge cases', () => {
  describe('parseManifest', () => {
    it('reads a manifest with an empty parts object', () => {
      // ARRANGE
      const text = '{ "schema": 1, "writer": "0.2.0", "parts": {} }';
      // ACT
      const manifest = parseManifest(text, BINARY);
      // ASSERT
      expect(manifest).toEqual({ schema: 1, writer: '0.2.0', parts: {} });
    });
  });

  describe('serializeManifest', () => {
    it('writes an empty parts object for an empty manifest', () => {
      // ARRANGE
      const empty: Manifest = { schema: 1, writer: '0.2.0', parts: {} };
      // ACT
      const actual = serializeManifest(empty);
      // ASSERT
      expect(actual).toBe('{\n  "parts": {},\n  "schema": 1,\n  "writer": "0.2.0"\n}\n');
    });

    it('sorts keys by code unit, not by locale', () => {
      // ARRANGE
      const mixed: Manifest = {
        schema: 1,
        writer: '0.2.0',
        parts: {
          [key('file:b')]: { policy: 'kept' },
          [key('file:B')]: { policy: 'kept' },
          [key('file:a')]: { policy: 'kept' },
        },
      };
      // ACT
      const actual = Object.keys((JSON.parse(serializeManifest(mixed)) as Manifest).parts);
      // ASSERT
      expect(actual).toEqual(['file:B', 'file:a', 'file:b']);
    });
  });
});
