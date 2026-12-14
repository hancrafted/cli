import { describe, expect, it } from 'vitest';
import { choicesOf } from './choices.pure.ts';

const config = (fields: Record<string, unknown>): string => JSON.stringify(fields);

const VALID = {
  integrations: ['archgate', 'oxlint'],
  adrPacks: ['hmod'],
  oxlintRules: ['complexity'],
  huskyHooks: ['pre-push'],
};

describe('success cases', () => {
  describe('choicesOf', () => {
    it('reads the four saved choices into answers', () => {
      // ARRANGE
      const text = config(VALID);
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ declared: VALID });
    });
  });
});

describe('failure cases', () => {
  describe('choicesOf', () => {
    it('names the missing key adrPacks', () => {
      // ARRANGE
      const { adrPacks: _missing, ...rest } = VALID;
      // ACT
      const choices = choicesOf(config(rest));
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining('adrPacks') });
    });

    it('names an integration this binary does not know', () => {
      // ARRANGE
      const text = config({ ...VALID, integrations: ['archgate', 'nope'] });
      // ACT
      const choices = choicesOf(text);
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining('nope') });
    });
  });
});

describe('edge cases', () => {
  describe('choicesOf', () => {
    it.each(['integrations', 'oxlintRules', 'huskyHooks'])('leaves the missing key %s to be inferred', (key) => {
      // ARRANGE
      const { [key]: _missing, ...rest } = VALID as Record<string, unknown>;
      // ACT
      const choices = choicesOf(config(rest));
      // ASSERT
      expect(choices).toEqual({ declared: expect.not.objectContaining({ [key]: expect.anything() }) });
    });
    it.each(['not json', '[]', '"text"'])('refuses %s as a config', (text) => {
      // ARRANGE
      const input = text;
      // ACT
      const choices = choicesOf(input);
      // ASSERT
      expect(choices).toHaveProperty('problem');
    });
  });
});
