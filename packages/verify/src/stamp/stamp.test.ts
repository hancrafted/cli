import { describe, expect, it } from 'vitest';

import { encodeStamp, inputsFingerprint, parseStamp, stampCovers } from './stamp.pure.ts';
import type { PassStamp } from './stamp.types.ts';

const stamp: PassStamp = {
  commit: 'a'.repeat(40),
  inputs: '1 hancrafted.config.yaml\n2 package.json',
  steps: ['build', 'lint', 'test'],
};
const NEEDED = ['lint', 'test'];

describe('success cases', () => {
  describe('stampCovers', () => {
    it('covers a push of the stamped commit under the same config, manifest and lockfile', () => {
      // ARRANGE
      const pushed = stamp.commit;
      // ACT
      const actual = stampCovers(stamp, { commit: pushed, inputs: stamp.inputs, steps: NEEDED });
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
        { name: 'hancrafted.config.yaml', hash: 'h1' },
        { name: 'package.json', hash: 'h2' },
      ];
      // ACT
      const actual = inputsFingerprint(hashes);
      // ASSERT
      expect(actual).toBe('h1 hancrafted.config.yaml\nh2 package.json');
    });
  });
});

describe('failure cases', () => {
  describe('stampCovers', () => {
    it('does not cover a different commit', () => {
      // ARRANGE
      const pushed = 'b'.repeat(40);
      // ACT
      const actual = stampCovers(stamp, { commit: pushed, inputs: stamp.inputs, steps: NEEDED });
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover the stamped commit once the config, the manifest or the lockfile changed', () => {
      // ARRANGE
      const changed = '3 hancrafted.config.yaml\n2 package.json';
      // ACT
      const actual = stampCovers(stamp, { commit: stamp.commit, inputs: changed, steps: NEEDED });
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover anything without a stamp', () => {
      // ARRANGE
      // ACT
      const actual = stampCovers(undefined, { commit: stamp.commit, inputs: stamp.inputs, steps: NEEDED });
      // ASSERT
      expect(actual).toBe(false);
    });

    it('does not cover a push whose plan needs a step the stamped run did not run', () => {
      // ARRANGE
      const needed = ['build-tests', 'lint'];
      // ACT
      const actual = stampCovers(stamp, { commit: stamp.commit, inputs: stamp.inputs, steps: needed });
      // ASSERT
      expect(actual).toBe(false);
    });
  });

  describe('parseStamp', () => {
    it('reads text that is not a stamp as no stamp', () => {
      // ARRANGE
      const texts = [
        '',
        'not json',
        '[]',
        '{"commit":1,"inputs":"x"}',
        '{"commit":"a"}',
        '{"commit":"","inputs":"x"}',
        '{"commit":"a","inputs":"x"}',
        '{"commit":"a","inputs":"x","steps":[1]}',
      ];
      // ACT
      const actual = texts.map((text) => parseStamp(text));
      // ASSERT
      expect(actual).toEqual(texts.map(() => undefined));
    });
  });
});

describe('edge cases', () => {
  describe('stampCovers', () => {
    it('covers nothing when the inputs could not be read', () => {
      // ARRANGE
      const empty = { ...stamp, inputs: '' };
      // ACT
      const actual = stampCovers(empty, { commit: stamp.commit, inputs: '', steps: NEEDED });
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
