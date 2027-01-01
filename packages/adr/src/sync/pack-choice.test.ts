import { describe, expect, it } from 'vitest';

import { choiceRecord } from './pack-choice.pure.ts';

const recorded = (text: string, packs?: readonly string[]): string | undefined =>
  choiceRecord({ kind: 'config', text, packs }, ['evl'])?.text;

describe('success cases', () => {
  it('adds the named pack to the list of the project', () => {
    // ARRANGE
    const text = '{\n  "adrPacks": [\n    "hmod"\n  ],\n  "slots": "off"\n}\n';
    // ACT
    const actual = recorded(text, ['hmod']);
    // ASSERT
    expect(actual).toBe('{\n  "adrPacks": ["hmod", "evl"],\n  "slots": "off"\n}\n');
  });
});

describe('failure cases', () => {
  it('changes no adrPacks inside another key', () => {
    // ARRANGE
    const text = '{\n  "other": { "adrPacks": ["x"] },\n  "adrPacks": ["hmod"]\n}\n';
    // ACT
    const actual = recorded(text, ['hmod']);
    // ASSERT
    expect(actual).toBe('{\n  "other": { "adrPacks": ["x"] },\n  "adrPacks": ["hmod", "evl"]\n}\n');
  });

  it('adds the key when only another key holds one', () => {
    // ARRANGE
    const text = '{\n  "other": [{ "adrPacks": ["x"] }]\n}\n';
    // ACT
    const actual = recorded(text);
    // ASSERT
    expect(actual).toBe('{\n  "other": [{ "adrPacks": ["x"] }],\n  "adrPacks": ["evl"]\n}\n');
  });
});

describe('edge cases', () => {
  it('takes no text that reads like the key for the key', () => {
    // ARRANGE
    const text = '{ "note": "\\"adrPacks\\": [1]", "name": "adrPacks", "adrPacks": ["a]b"] }';
    // ACT
    const actual = recorded(text, ['a]b']);
    // ASSERT
    expect(actual).toBe('{ "note": "\\"adrPacks\\": [1]", "name": "adrPacks", "adrPacks": ["a]b", "evl"] }');
  });
});
