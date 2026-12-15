import { describe, expect, it } from 'vitest';
import { npmEnvironment } from './update-e2e-previous.ts';

describe('success cases', () => {
  describe('npmEnvironment', () => {
    it('lets npm reach the network only when the run warms the cache', () => {
      // ARRANGE
      const warm = { npm_config_prefer_offline: 'true' };
      // ACT
      const environment = npmEnvironment('warm');
      // ASSERT
      expect(environment).toEqual(warm);
    });
  });
});

describe('failure cases', () => {
  describe('npmEnvironment', () => {
    it('makes npm fail on a package its cache lacks instead of fetching it', () => {
      // ARRANGE
      const offline = { npm_config_offline: 'true' };
      // ACT
      const environment = npmEnvironment('offline');
      // ASSERT
      expect(environment).toEqual(offline);
    });
  });
});

describe('edge cases', () => {
  describe('npmEnvironment', () => {
    it('never sets both modes at once', () => {
      // ARRANGE
      const both = ['npm_config_offline', 'npm_config_prefer_offline'];
      // ACT
      const keys = Object.keys(npmEnvironment('offline'));
      // ASSERT
      expect(both.filter((key) => keys.includes(key))).toHaveLength(1);
    });
  });
});
