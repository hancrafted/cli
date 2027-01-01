import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  BEFORE_THE_MANIFEST,
  ColdCache,
  coldCacheCause,
  failure,
  FIRST_MANIFEST,
  npmEnvironment,
  retryAfter,
} from './update-e2e-previous.ts';

const FROZEN_INITS = resolve('packages/init/fixtures/inits');

const frozenInits = readdirSync(FROZEN_INITS)
  .filter((name) => name.endsWith('.json'))
  .toSorted();

const madeBy = (name: string): string =>
  (JSON.parse(readFileSync(join(FROZEN_INITS, name), 'utf8')) as { made: string }).made;

const UNCACHED_TARBALL = [
  'npm error code ENOTCACHED',
  "npm error request to https://registry.npmjs.org/promptfoo/-/promptfoo-0.127.0.tgz failed: cache mode is 'only-if-cached' but no cached response is available.",
].join('\n');

const inThisHistory = (commit: string): boolean =>
  spawnSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { stdio: 'ignore' }).status === 0;

describe('success cases', () => {
  describe('npmEnvironment', () => {
    it('lets npm reach the network only when the run warms the cache', () => {
      // ARRANGE
      const warm = { npm_config_prefer_offline: 'true', npm_config_loglevel: 'notice' };
      // ACT
      const environment = npmEnvironment('warm');
      // ASSERT
      expect(environment).toEqual(warm);
    });
  });

  describe('coldCacheCause', () => {
    it('names the request npm could not answer from its cache', () => {
      // ARRANGE
      const cause = 'request to https://registry.npmjs.org/promptfoo/-/promptfoo-0.127.0.tgz';
      // ACT
      const actual = coldCacheCause(UNCACHED_TARBALL);
      // ASSERT
      expect(actual).toBe(cause);
    });
  });

  describe('retryAfter', () => {
    it('retries an offline run that met a cold cache once with the network', () => {
      // ARRANGE
      const warm = 'warm';
      // ACT
      const actual = retryAfter(new ColdCache('request to https://registry.npmjs.org/vite', 'init'), 'offline');
      // ASSERT
      expect(actual).toBe(warm);
    });
  });

  describe('failure', () => {
    it('reads the previous init failing on a cold cache as a cold cache', () => {
      // ARRANGE
      const ran = { code: 3, signal: null, stdout: 'init: npm install exited with code 1', stderr: UNCACHED_TARBALL };
      // ACT
      const actual = failure('previous binary init --yes', ran);
      // ASSERT
      expect(actual).toBeInstanceOf(ColdCache);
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
      const offline = { npm_config_offline: 'true', npm_config_loglevel: 'notice' };
      // ACT
      const environment = npmEnvironment('offline');
      // ASSERT
      expect(environment).toEqual(offline);
    });
  });

  describe('coldCacheCause', () => {
    it('does not read another npm error as a cold cache', () => {
      // ARRANGE
      const notFound =
        'npm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/promptfo - Not found';
      // ACT
      const actual = coldCacheCause(notFound);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('retryAfter', () => {
    it('does not retry a run that already had the network, so the retry happens once', () => {
      // ARRANGE
      const cold = new ColdCache('request to https://registry.npmjs.org/vite', 'npm ci');
      // ACT
      const actual = retryAfter(cold, 'warm');
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('does not retry an offline run that failed for another reason', () => {
      // ARRANGE
      const other = new Error('second update changed: package.json');
      // ACT
      const actual = retryAfter(other, 'offline');
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('failure', () => {
    it('reads another failure as a plain error that names the step and its output', () => {
      // ARRANGE
      const ran = { code: 1, signal: null, stdout: '', stderr: 'npm error code E404' };
      // ACT
      const actual = failure('npm ci from the lockfile of 744c3182', ran);
      // ASSERT
      expect([actual instanceof ColdCache, actual.message]).toEqual([
        false,
        'npm ci from the lockfile of 744c3182: exit 1\n  stderr: npm error code E404',
      ]);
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

  describe('coldCacheCause', () => {
    it('names a package document npm could not answer, as an install of ranges asks for one', () => {
      // ARRANGE
      const output =
        "npm error code ENOTCACHED\nnpm error request to https://registry.npmjs.org/@opencode-ai%2fsdk failed: cache mode is 'only-if-cached' but no cached response is available.";
      const cause = 'request to https://registry.npmjs.org/@opencode-ai%2fsdk';
      // ACT
      const actual = coldCacheCause(output);
      // ASSERT
      expect(actual).toBe(cause);
    });

    it('still reads a cold cache when npm printed only its error code', () => {
      // ARRANGE
      const cause = 'npm error code ENOTCACHED';
      // ACT
      const actual = coldCacheCause('npm error code ENOTCACHED\n');
      // ASSERT
      expect(actual).toBe(cause);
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
