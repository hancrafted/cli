import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GIT_IDENTITY } from './adopter-eval-environment.ts';
import { invoke } from './adopter-eval-process.ts';
import {
  ColdCache,
  coldCacheCause,
  failure,
  newestRelease,
  npmEnvironment,
  retryAfter,
} from './update-e2e-previous.ts';

const UNCACHED_TARBALL = [
  'npm error code ENOTCACHED',
  "npm error request to https://registry.npmjs.org/promptfoo/-/promptfoo-0.127.0.tgz failed: cache mode is 'only-if-cached' but no cached response is available.",
].join('\n');

let repository: string;

async function git(...args: string[]): Promise<void> {
  const ran = await invoke({ command: 'git', args: [...GIT_IDENTITY, ...args], cwd: repository });
  if (ran.code !== 0) throw new Error(`git ${args.join(' ')}: ${ran.stderr}`);
}

async function commitTagged(...tags: string[]): Promise<void> {
  await git('commit', '--quiet', '--allow-empty', '-m', 'a commit');
  for (const tag of tags) await git('tag', tag);
}

beforeEach(async () => {
  repository = mkdtempSync(join(tmpdir(), 'newest-release-'));
  await git('init', '--quiet');
});

afterEach(() => rmSync(repository, { recursive: true, force: true }));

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

  describe('newestRelease', () => {
    it('names the highest version and not the last one in the alphabet', async () => {
      // ARRANGE
      await commitTagged('v0.9.0');
      await commitTagged('v0.10.0', 'nightly');
      await commitTagged();
      // ACT
      const release = await newestRelease(repository);
      // ASSERT
      expect(release).toBe('v0.10.0');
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

  describe('newestRelease', () => {
    it('says that no release tag is there and how to fetch the tags', async () => {
      // ARRANGE
      await commitTagged('nightly');
      // ACT
      const attempt = newestRelease(repository);
      // ASSERT
      await expect(attempt).rejects.toThrow(/no release tag v\* before this commit.*git fetch --tags/);
    });
  });
});

describe('edge cases', () => {
  describe('newestRelease', () => {
    it('skips the tag of this commit, because the release workflow runs the gate on the new tag', async () => {
      // ARRANGE
      await commitTagged('v0.3.3');
      await commitTagged('v0.4.0');
      // ACT
      const release = await newestRelease(repository);
      // ASSERT
      expect(release).toBe('v0.3.3');
    });
  });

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
});
