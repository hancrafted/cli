import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { realWorld } from './support/adapters.ts';

describe('success cases', () => {
  it('reads binary data without decoding it as UTF-8', () => {
    // ARRANGE
    const { ports, at } = realWorld();
    const path = at('data.bin');
    const bytes = new Uint8Array([0x00, 0xff, 0x80, 0x0a]);
    writeFileSync(path, bytes);

    // ACT
    const actual = ports.fs.readBytes(path);

    // ASSERT
    expect(actual).toEqual(bytes);
  });
});

describe('failure cases', () => {
  it('returns no bytes for a dangling link', () => {
    // ARRANGE
    const { ports, at } = realWorld();
    const path = at('dangling');
    ports.fs.link('missing.bin', path);

    // ACT
    const actual = ports.fs.readBytes(path);

    // ASSERT
    expect(actual).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('distinguishes an empty file from a missing file', () => {
    // ARRANGE
    const { ports, at } = realWorld();
    const path = at('empty.bin');
    const empty = new Uint8Array();
    writeFileSync(path, empty);

    // ACT
    const actual = ports.fs.readBytes(path);

    // ASSERT
    expect(actual).toEqual(empty);
  });
});
