import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

describe('success cases', () => {
  describe('asks-concern-choice', () => {
    it('passes when the concern question offers product, engineering and verification', () => {
      // ARRANGE
      const output = example('offers-three-concerns.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the question only asks update or another concern and names two options', () => {
      // ARRANGE
      const output = example('asks-update-or-another-concern.md');

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the concern question has any heading, because it is found by its id', () => {
      // ARRANGE
      const output = '❓ **C2 · Who decides what here?**\n\n1. Product.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when it must recommend verification and the Recommendation picks the Verification option by number', () => {
      // ARRANGE
      const output = example('recommends-verification-by-number.md');
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when it must recommend verification and the recommended option names it in parentheses', () => {
      // ARRANGE
      const output = example('recommends-verification-in-parentheses.md');
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when it must recommend verification and the Recommendation names it', () => {
      // ARRANGE
      const output = example('recommends-verification-by-name.md');
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when it must recommend verification and the Verification option is listed first and picked by number', () => {
      // ARRANGE
      const output = example('recommends-reordered-verification.md');
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('asks-concern-choice', () => {
    it('fails when the concerns appear only as a saved answer listed with an arrow', () => {
      // ARRANGE
      const output = example('lists-concerns-as-saved-answer.md');
      const missing = 'no question asks the concern';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toBe(missing);
    });

    it('fails when it must recommend verification and the Recommendation picks the saved Product and Engineering', () => {
      // ARRANGE
      const output = example('recommends-the-saved-profile.md');
      const recommended = 'product, engineering';
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(recommended);
    });

    it('fails when it must recommend verification and the question carries no Recommendation', () => {
      // ARRANGE
      const output = example('asks-without-recommendation.md');
      const none = 'no Recommendation';
      const config = { recommends: 'verification' };

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(none);
    });

    it('fails when config.recommends names no concern', () => {
      // ARRANGE
      const output = example('offers-three-concerns.md');
      const config = { recommends: 'design' };
      const named = 'config.recommends';

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(named);
    });
  });
});

describe('edge cases', () => {
  describe('asks-concern-choice', () => {
    it('fails when the output is empty', () => {
      // ARRANGE
      const empty = '';

      // ACT
      const result = grade(empty, {});

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('passes when the concerns are written in capitals', () => {
      // ARRANGE
      const output = '❓ **C2 · Which concerns do you own?**\n\n1. PRODUCT.\n2. ENGINEERING.\n3. VERIFICATION.\n';

      // ACT
      const result = grade(output, {});

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});
