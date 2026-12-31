import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVitest } from 'vitest/node';
import { parse } from 'yaml';
import { REPOSITORY } from '../../acceptance/hancrafted.ts';

const SUITES = '{packages,tooling}/*/acceptance';
const FOLDERS = `${SUITES}/cases/{,*/}{success,failure,edge}/*`;
const CASES = globSync(FOLDERS).map((folder) => join(folder, 'case.yaml'));

async function collection() {
  const vitest = await createVitest('test', {
    config: 'vitest.acceptance.config.ts',
    project: 'source',
    watch: false,
    reporters: [],
    maxWorkers: 2,
  });
  try {
    const { testModules, unhandledErrors } = await vitest.collect([], { staticParse: false });
    const errors = [...unhandledErrors, ...testModules.flatMap((file) => file.errors())];
    if (errors.length > 0) throw new AggregateError(errors, 'Acceptance suite collection failed');
    const files = new Set<string>();
    const registered = new Set<string>();
    for (const file of testModules) {
      const path = relative(REPOSITORY, file.moduleId);
      files.add(path);
      const runnable = [...file.children.allTests()].filter((test) => test.options.mode === 'run');
      for (const test of runnable) registered.add(`${path} > ${test.fullName.split(': ')[0]}`);
    }
    return { files, registered };
  } finally {
    await vitest.close();
  }
}

function registration(path: string): string {
  const [suite, inside] = path.split('/cases/');
  const [name, block, group] = dirname(inside).split('/').reverse();
  const runner = group ?? basename(dirname(suite));
  return `${join(suite, `${runner}.acceptance.test.ts`)} > ${block} cases > ${name}`;
}

describe('success cases', () => {
  it('collects every Acceptance test file and every case in its group and block', async () => {
    // ARRANGE
    const tests = globSync(`${SUITES}/*.acceptance.test.ts`);
    const declarations = globSync(`${SUITES}/cases/**/case.yaml`, { exclude: [`${FOLDERS}/{input,output}/**`] });
    // ACT
    const { files, registered } = await collection();
    // ASSERT
    expect(declarations.toSorted()).toEqual(CASES.toSorted());
    expect([
      ...tests.filter((test) => !files.has(test)),
      ...CASES.filter((path) => !registered.has(registration(path))),
    ]).toEqual([]);
  });
});

describe('failure cases', () => {
  it('rejects a misspelt setting that would silently ignore line order', () => {
    // ARRANGE
    const allowed = 'in any order';
    // ACT
    const invalid = CASES.filter((path) => {
      const { lines } = parse(readFileSync(path, 'utf8')) as { lines?: unknown };
      return lines !== undefined && lines !== allowed;
    });
    // ASSERT
    expect(invalid).toEqual([]);
  });
});

describe('edge cases', () => {
  it('does not let one registration stand for two different cases', () => {
    // ARRANGE
    const names = CASES.map(registration);
    // ACT
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
    // ASSERT
    expect(duplicates).toEqual([]);
  });
});
