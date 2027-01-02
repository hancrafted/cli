import { describe, expect, it } from 'vitest';

import { withKeptScripts } from './kept-scripts.pure.ts';

const manifest = (scripts: Record<string, string>): string => `${JSON.stringify({ name: 'shop', scripts }, null, 2)}\n`;

describe('success cases', () => {
  it('puts a named script back and leaves every other change of the command', () => {
    // ARRANGE
    const before = manifest({ 'check:docs': 'a', lint: 'b' });
    const after = manifest({ 'check:docs': 'a && old', lint: 'c', guard: 'd' });
    // ACT
    const actual = withKeptScripts(before, after, ['check:docs']);
    // ASSERT
    expect(actual).toBe(manifest({ 'check:docs': 'a', lint: 'c', guard: 'd' }));
  });
});

describe('failure cases', () => {
  it('leaves a file that is no JSON as the command wrote it', () => {
    // ARRANGE
    const broken = '{ nope';
    // ACT
    const actual = withKeptScripts(broken, broken, ['check:docs']);
    // ASSERT
    expect(actual).toBe(broken);
  });
});

describe('edge cases', () => {
  it('leaves a script that was not there before the command', () => {
    // ARRANGE
    const after = manifest({ 'check:docs': 'new' });
    // ACT
    const actual = [undefined, manifest({})].map((before) => withKeptScripts(before, after, ['check:docs']));
    // ASSERT
    expect(actual).toEqual([after, after]);
  });
});
