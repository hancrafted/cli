import { describe, expect, it } from 'vitest';
import { ADAPTERS } from './support/adapters.ts';

const SHA256_OF_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const SHA256_OF_NOTHING = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const SHA256_OF_LETTER_AND_CRLF = '64da669b12bbeda0ca8f2840891bd8834e5b8206f24c7703e20ac1d472612b0e';
const SHA256_OF_LETTER_AND_LF = 'edd3a863872a04239eb29ad4bc12fc892b3d4ae57cc7e786a3697816f8e141c2';
const SHA256_OF_BYTE_FF = 'a8100ae6aa1940d0b663bb31cd466142ebbdbd5187131b92d93818987832eb89';

describe('success cases', () => {
  describe.each(ADAPTERS)('%s hash', (_name, make) => {
    it('hashes text as the sha256sum of its UTF-8 bytes, and bytes as they are', () => {
      // ARRANGE
      const { hash } = make().ports;
      const data = ['abc', 'é\r\n', 'é\n', new Uint8Array([0xff])];
      const expected = [SHA256_OF_ABC, SHA256_OF_LETTER_AND_CRLF, SHA256_OF_LETTER_AND_LF, SHA256_OF_BYTE_FF];

      // ACT
      const hashes = data.map((entry) => hash.sha256(entry));

      // ASSERT
      expect(hashes).toEqual(expected);
    });
  });

  describe.each(ADAPTERS)('%s clock', (_name, make) => {
    it('has moved on by at least the time that it slept', async () => {
      // ARRANGE
      const { clock } = make().ports;
      const duration = 30;
      const before = clock.now();

      // ACT
      await clock.sleep(duration);

      // ASSERT
      expect(clock.now() - before).toBeGreaterThanOrEqual(duration);
    });
  });
});

describe('failure cases', () => {
  describe.each(ADAPTERS)('%s clock', (_name, make) => {
    it('repeats a task while time passes, and never again once it is cancelled', async () => {
      // ARRANGE
      const { clock } = make().ports;
      const least = 2;
      let runs = 0;
      const cancel = clock.repeat(5, () => {
        runs += 1;
      });

      // ACT
      await clock.sleep(200);
      cancel();
      const whenCancelled = runs;
      await clock.sleep(50);

      // ASSERT
      expect(whenCancelled).toBeGreaterThanOrEqual(least);
      expect(runs).toBe(whenCancelled);
    });
  });
});

describe('edge cases', () => {
  describe.each(ADAPTERS)('%s hash', (_name, make) => {
    it('hashes nothing', () => {
      // ARRANGE
      const { hash } = make().ports;

      // ACT
      const hashes = [hash.sha256(''), hash.sha256(new Uint8Array())];

      // ASSERT
      expect(hashes).toEqual([SHA256_OF_NOTHING, SHA256_OF_NOTHING]);
    });
  });
});
