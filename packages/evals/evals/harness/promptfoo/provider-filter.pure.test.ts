import { describe, expect, it } from 'vitest';

import { providersToRun } from './provider-filter.pure.ts';
import type { ConfiguredProvider } from './run-config.pure.ts';

const CLAUDE: ConfiguredProvider = { agent: 'claude', label: 'claude', id: 'file:///run/provider.mjs' };
const COPILOT: ConfiguredProvider = { agent: 'copilot', label: 'copilot', id: 'file:///run/provider.mjs' };
const BOTH = [CLAUDE, COPILOT];

describe('success cases', () => {
  describe('providersToRun', () => {
    it('keeps only the providers whose label matches --filter-providers', () => {
      // ARRANGE
      const pattern = '^claude$';

      // ACT
      const chosen = providersToRun(BOTH, pattern);

      // ASSERT
      expect(chosen).toEqual([CLAUDE]);
    });

    it('matches the regex unanchored, as promptfoo does', () => {
      // ARRANGE
      const pattern = 'pilo';

      // ACT
      const chosen = providersToRun(BOTH, pattern);

      // ASSERT
      expect(chosen).toEqual([COPILOT]);
    });
  });
});

describe('failure cases', () => {
  describe('providersToRun', () => {
    it('keeps every provider when no filter is given', () => {
      // ARRANGE
      const pattern = undefined;

      // ACT
      const chosen = providersToRun(BOTH, pattern);

      // ASSERT
      expect(chosen).toEqual(BOTH);
    });

    it('keeps every provider when the regex is invalid, so promptfoo reports it', () => {
      // ARRANGE
      const pattern = '(';

      // ACT
      const chosen = providersToRun(BOTH, pattern);

      // ASSERT
      expect(chosen).toEqual(BOTH);
    });
  });
});

describe('edge cases', () => {
  describe('providersToRun', () => {
    it('keeps none when nothing matches', () => {
      // ARRANGE
      const pattern = 'nomatch';

      // ACT
      const chosen = providersToRun(BOTH, pattern);

      // ASSERT
      expect(chosen).toEqual([]);
    });

    it('matches a provider with no label on its id', () => {
      // ARRANGE
      const unlabelled: ConfiguredProvider = { agent: 'fake', id: 'file:///run/provider.mjs' };

      // ACT
      const chosen = providersToRun([unlabelled], 'provider');

      // ASSERT
      expect(chosen).toEqual([unlabelled]);
    });
  });
});
