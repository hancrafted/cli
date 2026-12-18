import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEFORE_THE_MANIFEST, FIRST_MANIFEST, npmEnvironment } from './update-e2e-previous.ts';

const FROZEN_INITS = resolve('packages/init/fixtures/inits');

const frozenInits = readdirSync(FROZEN_INITS)
  .filter((name) => name.endsWith('.json'))
  .toSorted();

const madeBy = (name: string): string =>
  (JSON.parse(readFileSync(join(FROZEN_INITS, name), 'utf8')) as { made: string }).made;

const inThisHistory = (commit: string): boolean =>
  spawnSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { stdio: 'ignore' }).status === 0;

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

  describe('the previous commits', () => {
    it('are in the history of this branch, which a clone of main holds, so git archive finds them', () => {
      // ARRANGE
      const none: string[] = [];
      // ACT
      const missing = [BEFORE_THE_MANIFEST, FIRST_MANIFEST].filter((commit) => !inThisHistory(commit));
      // ASSERT
      expect(missing).toEqual(none);
    });

    it.each(frozenInits)('%s was made by a commit in the history of this branch', (name) => {
      // ARRANGE
      const inHistory = true;
      // ACT
      const actual = inThisHistory(madeBy(name));
      // ASSERT
      expect(actual).toBe(inHistory);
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

  describe('the previous commits', () => {
    it('do not count a commit this repository never made as in its history', () => {
      // ARRANGE
      const unknown = '0'.repeat(40);
      const inHistory = false;
      // ACT
      const actual = inThisHistory(unknown);
      // ASSERT
      expect(actual).toBe(inHistory);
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

  describe('the previous commits', () => {
    it.each(frozenInits)('%s is named for the first eight characters of the commit that made it', (name) => {
      // ARRANGE
      const suffix = `-${madeBy(name).slice(0, 8)}.json`;
      const named = true;
      // ACT
      const actual = name.endsWith(suffix);
      // ASSERT
      expect(actual).toBe(named);
    });
  });
});
