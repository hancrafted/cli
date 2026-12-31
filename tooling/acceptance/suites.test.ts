import { globSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, REPOSITORY } from './hancrafted.ts';

const FIXTURE = /\/acceptance\/(?:cases|projects)\//;
const INSIDE_CASE = /\/(?:input|output|projects)\//;
const CASE = /^(.+?\/acceptance)\/cases\/(.+)\/case\.yaml$/;
const PLACE = /^(?:(.+)\/)?(?:success|failure|edge)\/[^/]+$/;

const filesNamed = (name: string): string[] =>
  globSync(`{packages,tooling}/*/acceptance/**/${name}`, { cwd: REPOSITORY }).toSorted();

const textOf = (suite: string, files: string): string =>
  globSync(files, { cwd: join(REPOSITORY, suite) })
    .map((name) => readFileSync(join(REPOSITORY, suite, name), 'utf8'))
    .join('\n');

function problemOf(path: string): string[] {
  const [, suite, inside] = CASE.exec(path) ?? ['', '', ''];
  const place = PLACE.exec(inside);
  if (place === null) return [`${path}: not in success/, failure/ or edge/`];
  const tests = textOf(suite, '*.acceptance.test.ts');
  const code = tests + textOf(suite, 'support/*.ts');
  const isRun = [suite, `${suite}/cases`].some((folder) => code.includes(`'${folder}'`));
  const group = place[1];
  return [
    ...(isRun ? [] : [`${path}: no test file runs ${suite}`]),
    ...(group === undefined || tests.includes(`'${group}'`) ? [] : [`${path}: no test file runs ${group}`]),
  ];
}

describe('success cases', () => {
  it('finds the cases of the suites', () => {
    // ARRANGE
    const own = 'tooling/gate/acceptance/cases/success/new-file/case.yaml';

    // ACT
    const problems = problemOf(own);

    // ASSERT
    expect(problems).toEqual([]);
  });
});

describe('failure cases', () => {
  it('has no case that no test file runs', () => {
    // ARRANGE
    const cases = filesNamed('case.yaml').filter((path) => !INSIDE_CASE.test(path));

    // ACT
    const problems = cases.flatMap(problemOf);

    // ASSERT
    expect(problems).toEqual([]);
  });

  it('has no fixture that Git ignores, because a fresh checkout would lack it', () => {
    // ARRANGE
    const fixtures = ['packages', 'tooling'].flatMap((root) =>
      ['cases', 'projects'].map((name) => `:(glob)${root}/*/acceptance/${name}/**`),
    );

    // ACT
    const ignored = git(REPOSITORY, 'ls-files', '--others', '--ignored', '--exclude-standard', '--', ...fixtures);

    // ASSERT
    expect(ignored).toBe('');
  });

  it('has no test file in a suite that no lane runs', () => {
    // ARRANGE
    const config = readFileSync(join(REPOSITORY, 'vitest.acceptance.config.ts'), 'utf8');
    const lane = [...config.matchAll(/'([^']+\.acceptance\.test\.ts)'/g)].map(([, glob]) => glob);
    const tests = filesNamed('*.test.ts').filter((path) => !FIXTURE.test(path));

    // ACT
    const left = tests.filter((path) => !lane.some((glob) => matchesGlob(path, glob)));

    // ASSERT
    expect(left).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names a case in a folder with a wrong name', () => {
    // ARRANGE
    const path = 'tooling/gate/acceptance/cases/failures/zebra/case.yaml';

    // ACT
    const problems = problemOf(path);

    // ASSERT
    expect(problems).toEqual([`${path}: not in success/, failure/ or edge/`]);
  });

  it('names a case in a group that no test file runs', () => {
    // ARRANGE
    const path = 'tooling/gate/acceptance/cases/zebra/failure/full/case.yaml';

    // ACT
    const problems = problemOf(path);

    // ASSERT
    expect(problems).toEqual([`${path}: no test file runs zebra`]);
  });
});
