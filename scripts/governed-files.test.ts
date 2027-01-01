import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { matchesGlob, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const repository = resolve(import.meta.dirname, '..');
const CODE_FILES = ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'].map((extension) => `*.${extension}`);
const PLUGIN = 'packages/adr/packs/oxlint-plugin/index.ts';
const PLUGIN_RULE = /^ {4}'([\w-]+)': codeRule\(/gm;
const TEST_DATA = /^packages\/[^/]+\/acceptance\/(?:cases|projects)\//;
const NOT_YET_GOVERNED = /^(?:skills\/to-review\/evals\/|\.audit\/lib\/)/;

interface OxlintConfig {
  readonly settings: { readonly hancrafted: { readonly governedFiles: readonly string[] } };
  readonly rules: Readonly<Record<string, unknown>>;
}

const config = JSON.parse(readFileSync(resolve(repository, '.oxlintrc.json'), 'utf8')) as OxlintConfig;
const tracked = execFileSync('git', ['ls-files', '-z', '--', ...CODE_FILES], { cwd: repository, encoding: 'utf8' })
  .split('\0')
  .filter((path) => path !== '');
const governed = (path: string): boolean =>
  config.settings.hancrafted.governedFiles.some((pattern) => matchesGlob(path, pattern));

describe('success cases', () => {
  it('switches every rule of the hancrafted plugin on', () => {
    // ARRANGE
    const source = readFileSync(resolve(repository, PLUGIN), 'utf8');
    const rules = [...source.matchAll(PLUGIN_RULE)].map(([, rule]) => `hancrafted/${rule}`);
    // ACT
    const switchedOn = Object.keys(config.rules).filter(
      (rule) => rule.startsWith('hancrafted/') && config.rules[rule] === 'error',
    );
    // ASSERT
    expect(switchedOn.toSorted()).toEqual(rules.toSorted());
  });
});

describe('failure cases', () => {
  it('names every tracked code file that the plugin does not govern', () => {
    // ARRANGE
    const known = (path: string): boolean => TEST_DATA.test(path) || NOT_YET_GOVERNED.test(path);
    // ACT
    const unknown = tracked.filter((path) => !governed(path) && !known(path));
    // ASSERT
    expect(unknown).toEqual([]);
  });
});

describe('edge cases', () => {
  it.each([
    'scripts/a.ts',
    '.archgate/adrs/a.rules.test.ts',
    'skills/drive/scripts/core/a.pure.ts',
    'vitest.config.ts',
  ])('governs %s', (path) => {
    // ARRANGE
    const expected = true;
    // ACT
    const actual = governed(path);
    // ASSERT
    expect(actual).toBe(expected);
  });
});
