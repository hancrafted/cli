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
    ['a list that is a text', { governedFiles: 'src/**' }, 'governedFiles" must be a non-empty list of strings'],
    ['an empty text', { packageFolders: '' }, 'packageFolders" entry "" must be a path'],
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
  it.each(['src', 'src/', '{src,data}', 'src/**/?.ts', 'src/**/[a-z].ts', '!data/**', '/src/**', '../src/**'])(
    'refuses %s, which would match no file and switch every code rule off',
    (pattern) => {
      // ARRANGE
      const settings = { governedFiles: ['src/a.ts', pattern] };
      // ACT
      const { exit, output } = lintProject({ rules: [RULE], files: FILES, settings });
      // ASSERT
      expect(exit).toBe(1);
      expect(output).toContain(`governedFiles" entry "${pattern}"`);
    },
  );

  it.each(['src/{a,b.ts', 'src/a},b.ts', 'src/a,b.ts', 'src/@(a|b).ts', 'src//a.ts', 'src\\a.ts'])(
    'refuses %s in each list of patterns',
    (pattern) => {
      // ARRANGE
      const settings = { testDataFiles: [pattern] };
      // ACT
      const { exit, output } = lintProject({ rules: [RULE], files: FILES, settings });
      // ASSERT
      expect(exit).toBe(1);
      expect(output).toContain(`testDataFiles" entry "${pattern}"`);
    },
  );

  it('takes one Package folder as a text, as HMOD-001 allows', () => {
    // ARRANGE
    const files = { 'src/modules/billing/index.ts': 'export {};\n', 'src/index.ts': 'export {};\n' };
    const settings = { packageFolders: 'src/modules/*' };
    // ACT
    const { findings } = lintProject({ rules: ['hmod-source-layout'], files, settings });
    // ASSERT
    expect(findings.map(({ path }) => path)).toEqual(['src/index.ts']);
  });

  it('refuses a comment in a public API that documents no export directly below it', () => {
    // ARRANGE
    const files = {
      'src/api.ts': '// prose\nexport const a = 1;\n',
      'src/apart.ts': '/** Adds. */\r\n\r\nexport const add = 1;\r\n',
    };
    // ACT
    const { findings } = lintProject({ rules: [RULE], files, settings: { publicApiFiles: ['src/*.ts'] } });
    // ASSERT
    expect(findings.map(({ path }) => path).toSorted()).toEqual(['src/apart.ts', 'src/api.ts'].toSorted());
  });

  it('finds the root of the repository by .oxlintrc.jsonc too', () => {
    // ARRANGE
    const settings = { governedFiles: ['src/a.ts'] };
    // ACT
    const answer = lintProject({ rules: [RULE], files: FILES, settings, folder: 'src', config: '.oxlintrc.jsonc' });
    // ASSERT
    expect(answer.findings.map(({ path }) => path)).toEqual(['a.ts']);
  });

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
