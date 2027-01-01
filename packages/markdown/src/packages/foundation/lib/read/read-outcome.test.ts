import { describe, expect, it } from 'vitest';

import { fileReadFor } from './read-outcome.pure';

const LOCATION = 'docs/read.md';

describe('success cases', () => {
  describe('fileReadFor', () => {
    it('passes the bytes through unchanged', () => {
      // ARRANGE
      const bytes = 'the file said this\n';
      const expected = { kind: 'text', text: bytes };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'text', text: bytes });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('fileReadFor', () => {
    it('maps the one errno that proves absence to absent', () => {
      // ARRANGE
      const missing = 'ENOENT';
      const expected = { kind: 'absent', location: LOCATION };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'failed', errorCode: missing });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('maps a permission refusal to unreadable', () => {
      // ARRANGE
      const refused = 'EACCES';
      const expected = { kind: 'unreadable', location: LOCATION };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'failed', errorCode: refused });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('maps a directory standing where a file was expected to unreadable', () => {
      // ARRANGE
      const directory = 'EISDIR';
      const expected = { kind: 'unreadable', location: LOCATION };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'failed', errorCode: directory });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('fileReadFor', () => {
    it('treats an errno the platform declined to name as unreadable rather than absent', () => {
      // ARRANGE
      const unnamed = undefined;
      const expected = { kind: 'unreadable', location: LOCATION };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'failed', errorCode: unnamed });
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('treats a symlink chain that closes on itself as unreadable', () => {
      // ARRANGE
      const looped = 'ELOOP';
      const expected = { kind: 'unreadable', location: LOCATION };
      // ACT
      const actual = fileReadFor(LOCATION, { kind: 'failed', errorCode: looped });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
