import { describe, expect, it } from 'vitest';

import { ManifestAheadError, parseManifest, serializeManifest } from './manifest.pure.ts';

const BINARY = '0.2.0';
const NEWER_BINARY = '9.9.9';

const hash = (digit: string): string => `sha256:${digit.repeat(64)}`;

const WITHOUT_BLOCK_COMMENTS = {
  parts: {
    'file:.nvmrc': { digest: hash('a'), policy: 'seed' },
    'file:ci.yml': { digest: hash('b'), policy: 'tool' },
    'skill:drive': { digest: hash('c'), policy: 'tool' },
  },
  schema: 1,
  writer: '0.2.0',
};

const WRITTEN_WITH_UNION_RECORDS_AND_COMMENTS = {
  parts: {
    'block:AGENTS.md#harness': { comment: 'html', digest: hash('d'), policy: 'tool' },
    'file:ci.yml': { policy: 'kept' },
    'line:.gitignore#dist': { digest: hash('e'), policy: 'union' },
  },
  schema: 1,
  writer: '0.2.0',
};

const WRITTEN_WITH_LABELS = { labels: hash('f'), ...WITHOUT_BLOCK_COMMENTS };

const WRITTEN_WITH_PENDING_LABELS = { labels: { pending: hash('1') }, ...WITHOUT_BLOCK_COMMENTS };

const ACCEPTED_FORMS = [
  ['no block comment style', WITHOUT_BLOCK_COMMENTS],
  ['union records and block comments', WRITTEN_WITH_UNION_RECORDS_AND_COMMENTS],
  ['a labels digest', WRITTEN_WITH_LABELS],
  ['pending labels', WRITTEN_WITH_PENDING_LABELS],
] as const;

const text = (shape: unknown): string => `${JSON.stringify(shape, null, 2)}\n`;

describe('success cases', () => {
  describe('a manifest an older binary wrote', () => {
    it.each(ACCEPTED_FORMS)('is read and written back unchanged: %s', (_name, shape) => {
      // ARRANGE
      const written = text(shape);
      // ACT
      const parsed = parseManifest(written, BINARY);
      // ASSERT
      expect(serializeManifest(parsed)).toBe(written);
    });

    it('is read by a newer binary', () => {
      // ARRANGE
      const written = text(WRITTEN_WITH_LABELS);
      // ACT
      const parsed = parseManifest(written, NEWER_BINARY);
      // ASSERT
      expect(parsed.writer).toBe(WRITTEN_WITH_LABELS.writer);
    });
  });
});

describe('failure cases', () => {
  describe('a manifest a newer binary wrote', () => {
    it('is refused with both versions named', () => {
      // ARRANGE
      const written = text({ ...WRITTEN_WITH_LABELS, writer: NEWER_BINARY });
      // ACT
      const parse = () => parseManifest(written, BINARY);
      // ASSERT
      expect(parse).toThrow(ManifestAheadError);
      expect(parse).toThrow(`last updated by hancrafted ${NEWER_BINARY}; this binary is ${BINARY}`);
    });

    it('is refused when it carries a field this binary does not know', () => {
      // ARRANGE
      const written = text({ ...WITHOUT_BLOCK_COMMENTS, writtenAt: 'now' });
      // ACT
      const parse = () => parseManifest(written, BINARY);
      // ASSERT
      expect(parse).toThrow(/unknown field writtenAt/);
    });

    it('is refused when it is a newer schema', () => {
      // ARRANGE
      const written = text({ ...WITHOUT_BLOCK_COMMENTS, schema: 2 });
      // ACT
      const parse = () => parseManifest(written, BINARY);
      // ASSERT
      expect(parse).toThrow(/schema 2 was written by a newer hancrafted/);
    });
  });
});

describe('edge cases', () => {
  describe('a manifest an older binary wrote', () => {
    it('is read when it records no part', () => {
      // ARRANGE
      const written = text({ parts: {}, schema: 1, writer: '0.1.0' });
      // ACT
      const parsed = parseManifest(written, BINARY);
      // ASSERT
      expect(parsed.parts).toEqual({});
    });
  });
});
