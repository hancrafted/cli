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
      const passthrough = ['--filter-providers', '^claude$'];

      // ACT
      const chosen = providersToRun(BOTH, passthrough);

      // ASSERT
      expect(chosen).toEqual([CLAUDE]);
    });

    it('reads the --filter-providers=<regex> and --filter-targets forms too', () => {
      // ARRANGE
      const equals = ['--filter-providers=^copilot$'];
      const alias = ['--filter-targets', '^copilot$'];

      // ACT
      const chosen = [providersToRun(BOTH, equals), providersToRun(BOTH, alias)];

      // ASSERT
      expect(chosen).toEqual([[COPILOT], [COPILOT]]);
    });

    it('matches the regex unanchored, as promptfoo does', () => {
      // ARRANGE
      const passthrough = ['--filter-providers', 'pilo'];

      // ACT
      const chosen = providersToRun(BOTH, passthrough);

      // ASSERT
      expect(chosen).toEqual([COPILOT]);
    });
  });
});

describe('failure cases', () => {
  describe('providersToRun', () => {
    it('keeps every provider when no filter is given', () => {
      // ARRANGE
      const passthrough = ['--filter-metadata', 'id=CAL01'];

      // ACT
      const chosen = providersToRun(BOTH, passthrough);

      // ASSERT
      expect(chosen).toEqual(BOTH);
    });

    it('keeps every provider when the regex is invalid, so promptfoo reports it', () => {
      // ARRANGE
      const passthrough = ['--filter-providers', '('];

      // ACT
      const chosen = providersToRun(BOTH, passthrough);

      // ASSERT
      expect(chosen).toEqual(BOTH);
    });
  });
});

describe('edge cases', () => {
  describe('providersToRun', () => {
    it('keeps none when nothing matches, and ignores a flag with no value', () => {
      // ARRANGE
      const nothing = ['--filter-providers', 'nomatch'];
      const dangling = ['--filter-providers'];

      // ACT
      const chosen = [providersToRun(BOTH, nothing), providersToRun(BOTH, dangling)];

      // ASSERT
      expect(chosen).toEqual([[], BOTH]);
    });

    it('matches a provider with no label on its id', () => {
      // ARRANGE
      const unlabelled: ConfiguredProvider = { agent: 'fake', id: 'file:///run/provider.mjs' };

      // ACT
      const chosen = providersToRun([unlabelled], ['--filter-providers', 'provider']);

      // ASSERT
      expect(chosen).toEqual([unlabelled]);
    });
  });
});
