import { lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  excerpt,
  GIT_ISOLATION,
  INSTALL_ATTEMPTS,
  linkNode,
  scrubbedPath,
  STALE_PREFIX,
  sweepStale,
} from './adopter-eval-environment.ts';

const HOUR_MILLISECONDS = 3_600_000;

const NOW = 1_800_000_000_000;

function folderModified(parent: string, name: string, ageMilliseconds: number): string {
  const folder = join(parent, name);
  mkdirSync(folder);
  const then = new Date(NOW - ageMilliseconds);
  utimesSync(folder, then, then);
  return folder;
}

describe('success cases', () => {
  describe('scrubbedPath', () => {
    it('drops every folder that holds promptfoo and puts the node stub first', () => {
      // ARRANGE
      const path = ['/opt/homebrew/bin', '/usr/bin', '/bin'].join(delimiter);
      const holdsPromptfoo = (folder: string) => folder === '/opt/homebrew/bin';
      // ACT
      const actual = scrubbedPath(path, '/stub', holdsPromptfoo);
      // ASSERT
      expect(actual).toBe(['/stub', '/usr/bin', '/bin'].join(delimiter));
    });
  });

  describe('linkNode', () => {
    it('makes a folder whose node is the running node', () => {
      // ARRANGE
      const parent = mkdtempSync(join(tmpdir(), 'link-node-'));
      const folder = join(parent, 'node-only');
      // ACT
      linkNode(folder);
      // ASSERT
      expect(realpathSync(join(folder, 'node'))).toBe(realpathSync(process.execPath));
      expect(readdirSync(folder)).toEqual(['node']);
      rmSync(parent, { recursive: true });
    });
  });

  describe('GIT_ISOLATION', () => {
    it('points git at no global file and no system file', () => {
      // ARRANGE
      const expected = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
      // ACT
      const actual = GIT_ISOLATION;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('INSTALL_ATTEMPTS', () => {
    it('tries the warm cache first and falls back to a cold cache with the network', () => {
      // ARRANGE
      const flags = INSTALL_ATTEMPTS.map((attempt) => attempt.flag);
      // ACT
      const actual = flags;
      // ASSERT
      expect(actual).toEqual(['--offline', '--prefer-offline']);
    });
  });

  describe('sweepStale', () => {
    it('removes adopter-eval folders older than the limit and keeps newer ones and other folders', () => {
      // ARRANGE
      const tmp = mkdtempSync(join(tmpdir(), 'sweep-'));
      const stale = folderModified(tmp, `${STALE_PREFIX}old`, 2 * HOUR_MILLISECONDS);
      const fresh = folderModified(tmp, `${STALE_PREFIX}new`, 1000);
      const other = folderModified(tmp, 'unrelated', 2 * HOUR_MILLISECONDS);
      // ACT
      const removed = sweepStale(tmp, NOW, HOUR_MILLISECONDS);
      // ASSERT
      expect(removed).toEqual([stale]);
      expect(() => lstatSync(stale)).toThrow();
      expect(lstatSync(fresh).isDirectory()).toBe(true);
      expect(lstatSync(other).isDirectory()).toBe(true);
      rmSync(tmp, { recursive: true });
    });
  });

  describe('excerpt', () => {
    it('keeps the end of a long text, where the error is', () => {
      // ARRANGE
      const text = `${'x'.repeat(2000)}the error`;
      // ACT
      const actual = excerpt(text);
      // ASSERT
      expect(actual.endsWith('the error')).toBe(true);
      expect(actual.length).toBeLessThan(700);
    });
  });
});

describe('failure cases', () => {
  describe('sweepStale', () => {
    it('returns nothing when the folder to sweep does not exist', () => {
      // ARRANGE
      const missing = join(tmpdir(), 'sweep-missing-folder');
      // ACT
      const actual = sweepStale(missing, NOW, HOUR_MILLISECONDS);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('excerpt', () => {
    it('trims a short text and returns it whole', () => {
      // ARRANGE
      const text = '  short\n';
      // ACT
      const actual = excerpt(text);
      // ASSERT
      expect(actual).toBe('short');
    });
  });
});
