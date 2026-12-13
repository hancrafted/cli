import { describe, expect, it } from 'vitest';
import { encodeStamp, inputsFingerprint, parseStamp, stampCovers, type PassStamp } from './stamp.pure.ts';

const stamp: PassStamp = { commit: 'a'.repeat(40), inputs: '1 harness.config.json\n2 package.json' };

describe('success cases', () => {
  describe('stampCovers', () => {
    it('covers a push of the stamped commit under the same config, manifest and lockfile', () => {
      // ARRANGE
      const pushed = [stamp.commit];
      // ACT
      const actual = stampCovers(stamp, pushed, stamp.inputs);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('covers a push of several refs that all point at the stamped commit', () => {
      // ARRANGE
      const pushed = [stamp.commit, stamp.commit];
      // ACT
      const actual = stampCovers(stamp, pushed, stamp.inputs);
      // ASSERT
      expect(actual).toBe(true);
    });
  });

  describe('encodeStamp', () => {
    it('reads back as the stamp it wrote', () => {
      // ARRANGE
      const text = encodeStamp(stamp);
      // ACT
      const actual = parseStamp(text);
      // ASSERT
      expect(actual).toEqual(stamp);
    });
  });

  describe('inputsFingerprint', () => {
    it('lists each input with its hash, one per line', () => {
      // ARRANGE
      const hashes = [
        { name: 'harness.config.json', hash: 'h1' },
        { name: 'package.json', hash: 'h2' },
      ];
      // ACT
      const actual = inputsFingerprint(hashes);
      // ASSERT
      expect(actual).toBe('h1 harness.config.json\nh2 package.json');
    });
  });
});

describe('failure cases', () => {
  describe('stampCovers', () => {
    it('does not cover a different commit', () => {
      // ARRANGE
      const pushed = ['b'.repeat(40)];
      // ACT
      const actual = stampCovers(stamp, pushed, stamp.inputs);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover a push of several commits when one of them is not the stamped one', () => {
      // ARRANGE
      const pushed = [stamp.commit, 'b'.repeat(40)];
      // ACT
      const actual = stampCovers(stamp, pushed, stamp.inputs);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover the stamped commit once the config, the manifest or the lockfile changed', () => {
      // ARRANGE
      const changed = '3 harness.config.json\n2 package.json';
      // ACT
      const actual = stampCovers(stamp, [stamp.commit], changed);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover anything without a stamp', () => {
      // ARRANGE
      // ACT
      const actual = stampCovers(undefined, [stamp.commit], stamp.inputs);
      // ASSERT
      expect(actual).toBe(false);
    });
  });

  describe('parseStamp', () => {
    it('reads text that is not a stamp as no stamp', () => {
      // ARRANGE
      const texts = ['', 'not json', '[]', '{"commit":1,"inputs":"x"}', '{"commit":"a"}', '{"commit":"","inputs":"x"}'];
      // ACT
      const actual = texts.map((text) => parseStamp(text));
      // ASSERT
      expect(actual).toEqual(texts.map(() => undefined));
    });
  });
});

describe('edge cases', () => {
  describe('stampCovers', () => {
    it('covers no push that names no commit, such as a branch deletion', () => {
      // ARRANGE
      // ACT
      const actual = stampCovers(stamp, [], stamp.inputs);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('covers nothing when the inputs could not be read', () => {
      // ARRANGE
      const empty = { commit: stamp.commit, inputs: '' };
      // ACT
      const actual = stampCovers(empty, [stamp.commit], '');
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
