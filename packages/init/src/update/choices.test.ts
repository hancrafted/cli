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
      expect(choices).toEqual({
        answers: {
          integrations: ['archgate', 'oxlint'],
          archgate: { packs: ['hmod'] },
          oxlint: { rules: ['complexity'] },
          husky: { hooks: ['pre-push'] },
        },
      });
    });
  });
});

describe('failure cases', () => {
  describe('choicesOf', () => {
    it.each(['integrations', 'adrPacks', 'oxlintRules', 'huskyHooks'])('names the missing key %s', (key) => {
      // ARRANGE
      const { [key]: _missing, ...rest } = VALID as Record<string, unknown>;
      // ACT
      const choices = choicesOf(config(rest));
      // ASSERT
      expect(choices).toEqual({ problem: expect.stringContaining(key) });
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
