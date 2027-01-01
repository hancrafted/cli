import { describe, expect, it } from 'vitest';

import { projectLinter, messagesAt } from './lint-project.testing.ts';

const lintProject = projectLinter(import.meta.dirname);
const RULE = 'no-comments';
const PROSE = '// This explains.\nexport const a = 1;\n';
const FILES = {
  'src/a.ts': PROSE,
  'src/table.generated.ts': PROSE,
  'src/api.ts': '/** Adds. */\nexport const add = 1;\n',
  'data/case.ts': PROSE,
  'other/b.js': PROSE,
};

const pathsWithFindings = (settings: Readonly<Record<string, unknown>> | undefined, folder = '.'): string[] =>
  lintProject({ rules: [RULE], files: FILES, settings, folder })
    .findings.map(({ path }) => path)
    .toSorted();

describe('success cases', () => {
  it('governs every file that oxlint reads when no setting names the governed files', () => {
    // ARRANGE
    const expected = ['data/case.ts', 'other/b.js', 'src/a.ts', 'src/api.ts'];
    // ACT
    const paths = pathsWithFindings(undefined);
    // ASSERT
    expect(paths).toEqual(expected);
  });

  it('leaves out test data, files that are not governed and the docs of a public API', () => {
    // ARRANGE
    const settings = { governedFiles: ['{src,data}/**'], testDataFiles: ['data/**'], publicApiFiles: ['src/api.ts'] };
    // ACT
    const paths = pathsWithFindings(settings);
    // ASSERT
    expect(paths).toEqual(['src/a.ts']);
  });
});

describe('failure cases', () => {
  it.each([
    ['an unknown setting', { governdFiles: ['src/**'] }, 'settings.hancrafted.governdFiles" is no setting'],
    ['an empty list', { governedFiles: [] }, 'governedFiles" must be a non-empty list of strings'],
    ['a list that is a text', { packageFolders: 'src' }, 'packageFolders" must be a non-empty list of strings'],
    ['a folder with another wildcard', { packageFolders: ['src/**'] }, 'and "**" is not one'],
  ])('fails the run and names %s', (_label, settings, expected) => {
    // ARRANGE
    const project = { rules: [RULE], files: FILES, settings };
    // ACT
    const { exit, output } = lintProject({ ...project });
    // ASSERT
    expect(exit).toBe(1);
    expect(output).toContain(expected);
  });
});

describe('edge cases', () => {
  it('reads the patterns from the folder of .oxlintrc.json when oxlint starts below it', () => {
    // ARRANGE
    const project = { rules: [RULE], files: FILES, settings: { governedFiles: ['src/a.ts'] }, folder: 'src' };
    // ACT
    const answer = lintProject(project);
    // ASSERT
    expect(messagesAt(answer, 'a.ts')).toContain('(HCODE-003 [no-comments])');
    expect(answer.findings).toHaveLength(1);
  });
});
