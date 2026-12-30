import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { MARKDOWN_CONFIG_FILE, REPOSITORY } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const FIXTURES = join(REPOSITORY, 'packages/markdown/fixtures/conformance');
export const EXPECTED_FILE = /^expected-.*\.json$/;
export const WRITTEN_BY_INDEX = '.expected-index';

export interface CheckAnswer {
  readonly result: {
    readonly summary: Readonly<Record<string, number>>;
    readonly files: readonly { readonly path: string }[];
  };
}

const LAYOUTS = {
  accepted: {
    required: ['expected-check.json', 'expected-governance.json'],
    optional: [
      'expected-assess.json',
      'expected-audit.json',
      'expected-batch-query.json',
      'expected-check-paths.json',
      'expected-index.json',
      'expected-query.json',
    ],
  },
  rejected: { required: ['expected-check-response.json', 'expected-rejection.json'], optional: [] },
} as const;

const fixtureFiles = readdirSync(FIXTURES, { recursive: true, encoding: 'utf8' });
const expectedFiles = fixtureFiles.filter((file) => EXPECTED_FILE.test(basename(file)));
const caseMarkers = [...expectedFiles, ...fixtureFiles.filter((file) => basename(file) === MARKDOWN_CONFIG_FILE)];

export const REJECTED_CASES = expectedFiles
  .filter((file) => basename(file) === 'expected-rejection.json')
  .map((file) => dirname(file))
  .toSorted();

export const ACCEPTED_CASES = [...new Set(caseMarkers.map((file) => dirname(file)))]
  .filter((folder) => !REJECTED_CASES.includes(folder))
  .toSorted();

export function expectedFileCount(name: string): number {
  return expectedFiles.filter((file) => basename(file) === name).length;
}

export const textOf = (folder: string, file: string): string | undefined =>
  existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : undefined;

export function jsonOf<T>(folder: string, file: string): T | undefined {
  const text = textOf(folder, file);
  return text === undefined ? undefined : (JSON.parse(text) as T);
}

function isEmpty(value: unknown): boolean {
  return typeof value !== 'object' || value === null || Object.keys(value).length === 0;
}

function fileProblems(name: string): string[] {
  const folder = join(FIXTURES, name);
  const { required, optional } = LAYOUTS[REJECTED_CASES.includes(name) ? 'rejected' : 'accepted'];
  const known: readonly string[] = [...required, ...optional];
  const present = readdirSync(folder).filter((file) => EXPECTED_FILE.test(file));
  return [
    ...required.filter((file) => !present.includes(file)).map((file) => `${name}: ${file} is missing`),
    ...present.filter((file) => !known.includes(file)).map((file) => `${name}: ${file} is no known name`),
    ...present.filter((file) => isEmpty(jsonOf(folder, file))).map((file) => `${name}: ${file} is empty`),
  ];
}

function documentProblems(name: string): string[] {
  const folder = join(FIXTURES, name);
  const check = jsonOf<CheckAnswer>(folder, 'expected-check.json');
  const lists = jsonOf<Partial<Record<string, string[]>>>(folder, 'expected-governance.json');
  if (check === undefined || lists === undefined) return [];
  const { governed = [], ungoverned = [] } = lists;
  const failing = check.result.files.map(({ path }) => path);
  const classified = [...failing, ...governed, ...ungoverned].toSorted();
  const documents = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md') && !file.startsWith(WRITTEN_BY_INDEX))
    .toSorted();
  const isComplete = JSON.stringify(classified) === JSON.stringify(documents);
  const isCounted = check.result.summary.governedFiles === failing.length + governed.length;
  return [
    ...(isComplete ? [] : [`${name}: a document is not exactly once in the check answer or a governance list`]),
    ...(isCounted ? [] : [`${name}: governedFiles differs from the listed documents`]),
  ];
}

export function layoutProblems(): string[] {
  return [...[...ACCEPTED_CASES, ...REJECTED_CASES].flatMap(fileProblems), ...ACCEPTED_CASES.flatMap(documentProblems)];
}
