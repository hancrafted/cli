import { spawn } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../../fixtures/conformance', import.meta.url));
const MAIN = resolve('..', 'cli', 'src', 'main.ts');
const SRC = fileURLToPath(new URL('../..', import.meta.url));

interface Answer {
  code: number | null;
  stdout: string;
  stderr: string;
}
type Frozen = Record<string, unknown>;
type Invocation = { name: string; args: string[]; code: number; stdout: unknown; stderr: string };
type IndexResponse = { result: { written?: string[]; unchanged?: string[] } };
type CheckSummary = { governedFiles: number; invalidFiles: number; invalidIndexes?: number };
type Check = { result: { summary: CheckSummary; files: { path: string }[] } };

const CONFIG = 'hancrafted.config.yaml';
const A_LINE_FOR_EACH_FAULT = /^(?:hancrafted\.config\.yaml:\d+: \S.*\n)+$/u;
const EXPECTED_INDEX_TREE = '.expected-index';
const EXPECTED_FILE = /^expected-.*\.json$/u;
const CASE_MARKERS = (file: string): boolean => EXPECTED_FILE.test(basename(file)) || basename(file) === CONFIG;

const FOLDERS = [
  ...new Set(
    readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
      .filter(CASE_MARKERS)
      .map((file) => dirname(file)),
  ),
].sort();

const EXPECTED_FILES_BY_KIND = {
  accepted: {
    required: ['expected-check.json', 'expected-governance.json'],
    optional: [
      'expected-audit.json',
      'expected-query.json',
      'expected-assess.json',
      'expected-batch-query.json',
      'expected-check-paths.json',
      'expected-index.json',
    ],
  },
  rejected: { required: ['expected-rejection.json', 'expected-check-response.json'], optional: [] },
} as const;

function hancrafted(dir: string, args: readonly string[]): Promise<Answer> {
  return new Promise((settle) => {
    const child = spawn(process.execPath, [MAIN, 'markdown', ...args], { cwd: dir });
    const chunks = { stdout: '', stderr: '' };
    child.stdout.on('data', (chunk: Buffer) => (chunks.stdout += chunk));
    child.stderr.on('data', (chunk: Buffer) => (chunks.stderr += chunk));
    child.on('close', (code) => settle({ code, ...chunks }));
  });
}

function frozenText(dir: string, file: string): string | undefined {
  const path = join(dir, file);
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

function frozenJson<T>(dir: string, file: string): T | undefined {
  const text = frozenText(dir, file);
  return text === undefined ? undefined : (JSON.parse(text) as T);
}

function isEmptyExpectation(dir: string, file: string): boolean {
  const value = frozenJson<unknown>(dir, file);
  if (Array.isArray(value)) return value.length === 0;
  return typeof value !== 'object' || value === null || Object.keys(value).length === 0;
}

function layoutProblems(dir: string): string[] {
  const present = readdirSync(dir).filter((file) => EXPECTED_FILE.test(file));
  const kind = present.includes('expected-rejection.json') ? 'rejected' : 'accepted';
  const { required, optional } = EXPECTED_FILES_BY_KIND[kind];
  const known: readonly string[] = [...required, ...optional];
  return [
    ...present.filter((file) => !known.includes(file)).map((file) => `unknown ${file} in a ${kind} folder`),
    ...required.filter((file) => !present.includes(file)).map((file) => `missing ${file}`),
    ...present.filter((file) => isEmptyExpectation(dir, file)).map((file) => `empty ${file}`),
  ];
}

const printed = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function markdownCases(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md') && !file.startsWith(EXPECTED_INDEX_TREE))
    .sort();
}

async function checkAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const text = frozenText(dir, 'expected-check.json');
  if (text === undefined) return;
  const run = await hancrafted(dir, []);
  const { invalidFiles, invalidIndexes = 0 } = (JSON.parse(text) as Check).result.summary;
  const stderr = frozenText(dir, 'expected-check-stderr.txt') ?? '';
  expected.check = { code: invalidFiles + invalidIndexes > 0 ? 1 : 0, stdout: text, stderr };
  actual.check = run;
}

async function rejectionAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const rejection = frozenJson(dir, 'expected-rejection.json');
  if (rejection === undefined) return;
  const run = await hancrafted(dir, []);
  const whole = frozenText(dir, 'expected-check-response.json');
  const stderr: unknown = existsSync(join(dir, CONFIG)) ? expect.stringMatching(A_LINE_FOR_EACH_FAULT) : '';
  expected.rejection = { code: 2, result: rejection, stdout: whole, stderr };
  const result = (JSON.parse(run.stdout) as { result: unknown }).result;
  actual.rejection = { code: run.code, result, stdout: run.stdout, stderr: run.stderr };
}

async function auditAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const text = frozenText(dir, 'expected-audit.json');
  if (text === undefined) return;
  expected.audit = { code: 0, stdout: text, stderr: '' };
  actual.audit = await hancrafted(dir, ['audit']);
}

async function queryAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const queries = frozenJson<Frozen>(dir, 'expected-query.json') ?? {};
  const runs = await Promise.all(Object.keys(queries).map((path) => hancrafted(dir, ['query', path])));
  Object.entries(queries).forEach(([path, answer], index) => {
    expected[`query ${path}`] = { code: 0, stdout: printed(answer), stderr: '' };
    actual[`query ${path}`] = runs[index];
  });
}

async function invocationAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const files = readdirSync(dir).filter((file) => /^expected-.*\.json$/u.test(file));
  for (const file of files) {
    const cases = frozenJson<unknown>(dir, file);
    if (!Array.isArray(cases)) continue;
    const runs = await Promise.all((cases as Invocation[]).map((one) => hancrafted(dir, one.args)));
    (cases as Invocation[]).forEach((one, index) => {
      const stdout = typeof one.stdout === 'string' ? one.stdout : printed(one.stdout);
      const usage = one.stderr === 'usage' && runs[index].stderr.startsWith('usage: hancrafted markdown');
      expected[`${file} ${one.name}`] = { code: one.code, stdout, stderr: one.stderr };
      actual[`${file} ${one.name}`] = { ...runs[index], stderr: usage ? 'usage' : runs[index].stderr };
    });
  }
}

function filesUnder(dir: string): Record<string, string> {
  if (!existsSync(dir)) return {};
  const found = readdirSync(dir, { recursive: true, encoding: 'utf8' }).flatMap((file) => {
    const path = join(dir, file);
    const kind = lstatSync(path);
    if (kind.isSymbolicLink()) return [[file, `-> ${readlinkSync(path)}`]];
    return kind.isFile() ? [[file, readFileSync(path, 'latin1')]] : [];
  });
  return Object.fromEntries(found);
}

async function indexAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const frozen = frozenJson<{ code: number; response: IndexResponse; stderr?: string }>(dir, 'expected-index.json');
  if (frozen === undefined) return;
  const copy = mkdtempSync(join(tmpdir(), 'markdown-index-'));
  try {
    cpSync(dir, copy, { recursive: true, verbatimSymlinks: true });
    const { code, response, stderr = '' } = frozen;
    const { written, unchanged } = response.result;
    const settled = { written: [], unchanged: [...(unchanged ?? []), ...(written ?? [])].sort() };
    const tree = { ...filesUnder(dir), ...filesUnder(join(dir, EXPECTED_INDEX_TREE)) };
    expected.index = { run: { code, stdout: printed(response), stderr }, tree };
    actual.index = { run: await hancrafted(copy, ['index']), tree: filesUnder(copy) };
    if (code !== 0) return;
    const again = await hancrafted(copy, ['index']);
    const repeated = (JSON.parse(again.stdout) as IndexResponse).result;
    const checked = await hancrafted(copy, ['check']);
    actual.checkAfterIndex = { stderr: checked.stderr, result: (JSON.parse(checked.stdout) as Frozen).result };
    expected.checkAfterIndex = { stderr: '', result: expect.objectContaining({ indexes: [], uncheckedIndexes: [] }) };
    expected.indexAgain = { code: 0, ...settled, tree };
    actual.indexAgain = {
      code: again.code,
      written: repeated.written,
      unchanged: [...(repeated.unchanged ?? [])].sort(),
      tree: filesUnder(copy),
    };
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

async function governanceAnswers(dir: string, expected: Frozen, actual: Frozen): Promise<void> {
  const check = frozenJson<Check>(dir, 'expected-check.json');
  if (check === undefined) return;
  const lists = frozenJson<Record<'governed' | 'ungoverned', string[]>>(dir, 'expected-governance.json');
  const governed = lists?.governed ?? [];
  const ungoverned = lists?.ungoverned ?? [];
  const failing = check.result.files.map((file) => file.path);
  expected.cases = markdownCases(dir);
  actual.cases = [...failing, ...governed, ...ungoverned].sort();
  expected.governedFiles = check.result.summary.governedFiles;
  actual.governedFiles = failing.length + governed.length;
  const scoped = async (paths: string[]) =>
    paths.length === 0 ? undefined : (JSON.parse((await hancrafted(dir, ['check', ...paths])).stdout) as Check);
  expected.governedAlone = { governedFiles: governed.length, invalidFiles: 0 };
  expected.ungovernedAlone = { governedFiles: 0, invalidFiles: 0 };
  const [clean, loose] = await Promise.all([scoped(governed), scoped(ungoverned)]);
  const counts = (one: Check | undefined) => ({
    governedFiles: one?.result.summary.governedFiles ?? 0,
    invalidFiles: one?.result.summary.invalidFiles ?? 0,
  });
  actual.governedAlone = counts(clean);
  actual.ungovernedAlone = counts(loose);
}

const REJECTED = FOLDERS.filter((folder) => existsSync(join(ROOT, folder, 'expected-rejection.json')));
const ACCEPTED = FOLDERS.filter((folder) => !REJECTED.includes(folder));

async function answersOf(folder: string): Promise<{ expected: Frozen; actual: Frozen }> {
  const dir = join(ROOT, folder);
  const expected: Frozen = { layout: [] };
  const actual: Frozen = { layout: layoutProblems(dir) };
  for (const answers of [
    checkAnswers,
    rejectionAnswers,
    auditAnswers,
    queryAnswers,
    invocationAnswers,
    governanceAnswers,
    indexAnswers,
  ]) {
    await answers(dir, expected, actual);
  }
  return { expected, actual };
}

describe('success cases', () => {
  it.each(ACCEPTED)('%s', async (folder) => {
    // ARRANGE
    const answers = answersOf(folder);
    // ACT
    const { expected, actual } = await answers;
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe.concurrent('failure cases', () => {
  it.each(REJECTED)('%s', async (folder) => {
    // ARRANGE
    const answers = answersOf(folder);
    // ACT
    const { expected, actual } = await answers;
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('freezes every declared CONFIG_ fault code in a rejected-config case, and no other', () => {
    // ARRANGE
    const declaredIn = [
      'response-contract/lib/config-fault.types.ts',
      'frontmatter-harness/lib/validate/fault.types.ts',
      'body-structure-harness/lib/validate/fault.types.ts',
    ];
    // ACT
    const frozen = REJECTED.flatMap((folder) => {
      const rejection = frozenJson<{ faults: { code: string }[] }>(join(ROOT, folder), 'expected-rejection.json');
      return (rejection?.faults ?? []).map((fault) => fault.code);
    });
    const declared = declaredIn.flatMap((file) => {
      const code = readFileSync(join(SRC, file), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gmu, '');
      return [...code.matchAll(/'(CONFIG_[A-Z_]+)'/gu)].map((match) => match[1]);
    });
    // ASSERT
    expect([...new Set(frozen)].sort()).toEqual([...new Set(declared)].sort());
  });
});
