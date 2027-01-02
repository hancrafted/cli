import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { changeKind } from './change-kind.pure.ts';

const config = parse(readFileSync(new URL('../../../../hancrafted.config.yaml', import.meta.url), 'utf8')) as {
  project: { documentFiles: string[] };
};
const { documentFiles } = config.project;

describe('success cases', () => {
  describe('project.documentFiles of this repository', () => {
    it.each(['markdown', 'slots', 'adr', 'init', 'verify', 'evals'])(
      'lets a change to the %s documents alone skip the tests',
      (domain) => {
        // ARRANGE
        const paths = [`packages/${domain}/docs/index.md`, `packages/${domain}/docs/decision-records/any.md`];
        // ACT
        const actual = changeKind(paths, documentFiles);
        // ASSERT
        expect(actual.docsOnly).toBe(true);
      },
    );
  });
});

describe('failure cases', () => {
  describe('project.documentFiles of this repository', () => {
    it.each(['packages/init/docs/reports/setup-knowledge.md', 'markdown-harness.config.yaml'])(
      'runs the tests for a change to %s, which tests read',
      (path) => {
        // ARRANGE
        const paths = [path];
        // ACT
        const actual = changeKind(paths, documentFiles);
        // ASSERT
        expect(actual.docsOnly).toBe(false);
      },
    );
  });
});

describe('edge cases', () => {
  describe('project.documentFiles of this repository', () => {
    it('runs the tests for a slots document that changed together with the config', () => {
      // ARRANGE
      const paths = ['packages/slots/docs/index.md', 'markdown-harness.config.yaml'];
      // ACT
      const actual = changeKind(paths, documentFiles);
      // ASSERT
      expect(actual.docsOnly).toBe(false);
    });
  });
});
