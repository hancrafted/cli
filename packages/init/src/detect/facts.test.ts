import { describe, expect, it } from 'vitest';

import { baseBranchOf, declaredBaseBranchOf, rootHuskyDeclarationOf } from './facts.pure.ts';
import type { BaseBranchSources } from './facts.types.ts';

const FOLDER = 'app';

const NO_HUSKY_FOLDER = false;

const HUSKY_FOLDER = true;

const NOTHING_DECLARED: BaseBranchSources = {
  declared: undefined,
  declaredAcceptedByGit: false,
  originHead: undefined,
  initDefaultBranch: undefined,
};

describe('success cases', () => {
  describe('rootHuskyDeclarationOf', () => {
    it.each([
      ['husky', '.husky', false],
      ['npx husky', '.husky', false],
      ['npx --no husky', '.husky', false],
      ['is-ci || husky', '.husky', false],
      ['npm test && husky', '.husky', false],
      ['echo start; husky', '.husky', false],
      ['(husky)', '.husky', false],
      ['husky && echo done', '.husky', false],
      ['node_modules/.bin/husky', '.husky', false],
      ['./node_modules/.bin/husky', '.husky', false],
      ['husky install', '.husky', true],
      ['husky install hooks', 'hooks', true],
      ['husky other/.husky', 'other/.husky', false],
      ['husky "other/.husky"', 'other/.husky', false],
      ["husky './other/.husky/'", 'other/.husky', false],
      ['husky ./other/.husky/', 'other/.husky', false],
      ['cd .. && husky a/b/.husky', 'a/b/.husky', false],
    ])('reads the prepare script %s as husky run for %s', (prepare, target, install) => {
      // ARRANGE
      const expected = { prepare, target, install };
      // ACT
      const actual = rootHuskyDeclarationOf(NO_HUSKY_FOLDER, { prepare }, FOLDER);
      // ASSERT
      expect(actual?.run).toEqual(expected);
    });

    it('declares husky with the root .husky folder alone', () => {
      // ARRANGE
      const expected = { huskyFolder: HUSKY_FOLDER };
      // ACT
      const actual = rootHuskyDeclarationOf(HUSKY_FOLDER, { prepare: 'echo none' }, FOLDER);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('baseBranchOf', () => {
    it('takes the declared baseBranch over origin/HEAD and init.defaultBranch', () => {
      // ARRANGE
      const sources = {
        declared: 'main',
        declaredAcceptedByGit: true,
        originHead: 'origin/feature/x',
        initDefaultBranch: 'trunk',
      };
      const expected = { kind: 'branch', branch: 'main' };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes origin/HEAD without its origin/ prefix when nothing is declared', () => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, originHead: 'origin/feature/x', initDefaultBranch: 'trunk' };
      const expected = { kind: 'branch', branch: 'feature/x' };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('takes init.defaultBranch when nothing is declared and origin/HEAD is unset', () => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, initDefaultBranch: 'trunk' };
      const expected = { kind: 'branch', branch: 'trunk' };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('falls back to main when nothing is declared or set', () => {
      // ARRANGE
      const expected = { kind: 'branch', branch: 'main' };
      // ACT
      const actual = baseBranchOf(NOTHING_DECLARED);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('declaredBaseBranchOf', () => {
    it('reads the baseBranch harness.config.json declares', () => {
      // ARRANGE
      const config = { baseBranch: 'main', integrations: [] };
      const expected = 'main';
      // ACT
      const actual = declaredBaseBranchOf(config);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });
});

describe('failure cases', () => {
  describe('rootHuskyDeclarationOf', () => {
    it.each(['echo husky', 'echo "husky"', 'husky-foo', 'nohusky', 'npm run husky:setup', 'mybin/notreallyhusky'])(
      'reads the prepare script %s as no husky run',
      (prepare) => {
        // ARRANGE
        const scripts = { prepare };
        // ACT
        const actual = rootHuskyDeclarationOf(NO_HUSKY_FOLDER, scripts, FOLDER);
        // ASSERT
        expect(actual).toBeUndefined();
      },
    );
  });

  describe('baseBranchOf', () => {
    it.each([[''], ['   '], [5], [['main']]])('reads the declared baseBranch %j as malformed', (declared) => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, declared, declaredAcceptedByGit: true, originHead: 'origin/main' };
      const expected = { kind: 'malformed', reason: 'not-a-branch-name', value: declared };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reads a declared baseBranch git rejects as malformed, not as origin/HEAD', () => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, declared: 'bad..name', originHead: 'origin/main' };
      const expected = { kind: 'malformed', reason: 'not-a-branch-name', value: 'bad..name' };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it.each([['origin/main'], ['refs/heads/main'], ['refs/remotes/origin/main']])(
      'reads the declared baseBranch %j git accepts as a ref, not a branch',
      (declared) => {
        // ARRANGE
        const sources = { ...NOTHING_DECLARED, declared, declaredAcceptedByGit: true, originHead: 'origin/main' };
        const expected = { kind: 'malformed', reason: 'ref-shaped', value: declared };
        // ACT
        const actual = baseBranchOf(sources);
        // ASSERT
        expect(actual).toEqual(expected);
      },
    );

    it('reads a ref-shaped declared baseBranch git rejects as not a branch name', () => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, declared: 'origin/bad..name', originHead: 'origin/main' };
      const expected = { kind: 'malformed', reason: 'not-a-branch-name', value: 'origin/bad..name' };
      // ACT
      const actual = baseBranchOf(sources);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('rootHuskyDeclarationOf', () => {
    it.each(['husky app/.husky', 'husky ./app/.husky/', 'husky "app/.husky"', 'cd .. && husky app/.husky'])(
      'reads the prepare script %s as husky run for this folder, so no declaration',
      (prepare) => {
        // ARRANGE
        const scripts = { prepare };
        // ACT
        const actual = rootHuskyDeclarationOf(HUSKY_FOLDER, scripts, FOLDER);
        // ASSERT
        expect(actual).toBeUndefined();
      },
    );

    it('keeps husky install of this folder as a declaration, since husky 9 install ignores the folder', () => {
      // ARRANGE
      const prepare = 'husky install app/.husky';
      const expected = { huskyFolder: NO_HUSKY_FOLDER, run: { prepare, target: 'app/.husky', install: true } };
      // ACT
      const actual = rootHuskyDeclarationOf(NO_HUSKY_FOLDER, { prepare }, FOLDER);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('baseBranchOf', () => {
    it.each([['origins/main'], ['feature/origin/x'], ['release/refs/1']])(
      'takes the declared baseBranch %j, which only contains a ref word',
      (declared) => {
        // ARRANGE
        const sources = { ...NOTHING_DECLARED, declared, declaredAcceptedByGit: true, originHead: 'origin/main' };
        const expected = { kind: 'branch', branch: declared };
        // ACT
        const actual = baseBranchOf(sources);
        // ASSERT
        expect(actual).toEqual(expected);
      },
    );
  });

  describe('declaredBaseBranchOf', () => {
    it.each([[{}], [{ baseBranch: null }]])('reads %j as no declared baseBranch, as verify does', (config) => {
      // ARRANGE
      const sources = { ...NOTHING_DECLARED, originHead: 'origin/trunk' };
      const expected = { kind: 'branch', branch: 'trunk' };
      // ACT
      const actual = baseBranchOf({ ...sources, declared: declaredBaseBranchOf(config) });
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
