import { describe, expect, it } from 'vitest';
import { rootHuskyDeclarationOf } from './facts.pure.ts';

const FOLDER = 'app';

const NO_HUSKY_FOLDER = false;

const HUSKY_FOLDER = true;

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
});
