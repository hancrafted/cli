import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { changeKind } from './change-kind.pure.ts';

const { docsGlobs } = JSON.parse(readFileSync(new URL('../../../../harness.config.json', import.meta.url), 'utf8')) as {
  docsGlobs: string[];
};

describe('success cases', () => {
  describe('the docsGlobs of this repository', () => {
    it.each(['markdown', 'slots', 'adr', 'init', 'verify', 'evals'])(
      'lets a change to the %s documents alone skip the tests',
      (domain) => {
        // ARRANGE
        const paths = [`packages/${domain}/docs/index.md`, `packages/${domain}/docs/decision-records/any.md`];
        // ACT
        const actual = changeKind(paths, docsGlobs);
        // ASSERT
        expect(actual.docsOnly).toBe(true);
      },
    );
  });
});

describe('failure cases', () => {
  describe('the docsGlobs of this repository', () => {
    it.each(['packages/init/docs/reports/setup-knowledge.md', 'markdown-harness.config.yaml'])(
      'runs the tests for a change to %s, which tests read',
      (path) => {
        // ARRANGE
        const paths = [path];
        // ACT
        const actual = changeKind(paths, docsGlobs);
        // ASSERT
        expect(actual.docsOnly).toBe(false);
      },
    );
  });
});

describe('edge cases', () => {
  describe('the docsGlobs of this repository', () => {
    it('runs the tests for a slots document that changed together with the config', () => {
      // ARRANGE
      const paths = ['packages/slots/docs/index.md', 'markdown-harness.config.yaml'];
      // ACT
      const actual = changeKind(paths, docsGlobs);
      // ASSERT
      expect(actual.docsOnly).toBe(false);
    });
  });
});
