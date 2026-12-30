import { spawn } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  commandLine,
  isolatedEnvironment,
  type Outcome,
  REPOSITORY,
  temporaryFolder,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { filesUnder, USAGE } from './markdown.ts';

const FIXTURES = join(REPOSITORY, 'packages/markdown/fixtures/conformance');
const EXPECTED_FILE = /^expected-.*\.json$/;
const WRITTEN_BY_INDEX = '.expected-index';

interface ListedInvocation {
  readonly name: string;
  readonly args: readonly string[];
  readonly code: number;
  readonly stdout: unknown;
  readonly stderr: string;
}

interface IndexCase {
  readonly code: number;
  readonly response: { readonly result: { readonly written?: string[]; readonly unchanged?: string[] } };
  readonly stderr?: string;
}

interface CheckAnswer {
  readonly result: { readonly summary: Readonly<Record<string, number>> };
}

type Run = (cwd: string, args: readonly string[]) => Promise<Outcome>;

export interface Comparison {
  readonly invocation: string;
  readonly expected: unknown;
  readonly actual: unknown;
}

const expectedFiles = readdirSync(FIXTURES, { recursive: true, encoding: 'utf8' }).filter((file) =>
  EXPECTED_FILE.test(basename(file)),
);

export const REJECTED_CASES = expectedFiles
  .filter((file) => basename(file) === 'expected-rejection.json')
  .map((file) => dirname(file))
  .toSorted();

export const ACCEPTED_CASES = [...new Set(expectedFiles.map((file) => dirname(file)))]
  .filter((folder) => !REJECTED_CASES.includes(folder))
  .toSorted();

export function expectedFileCount(name: string): number {
  return expectedFiles.filter((file) => basename(file) === name).length;
}

const textOf = (folder: string, file: string): string | undefined =>
  existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : undefined;

function jsonOf<T>(folder: string, file: string): T | undefined {
  const text = textOf(folder, file);
  return text === undefined ? undefined : (JSON.parse(text) as T);
}

const printed = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function isolatedRun(): Run {
  const env = isolatedEnvironment();
  return (cwd, args) =>
    new Promise((settle, fail) => {
      const [command, line] = commandLine('markdown', ...args);
      const child = spawn(command, line, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
      const written = { stdout: '', stderr: '' };
      child.stdout.setEncoding('utf8').on('data', (text: string) => (written.stdout += text));
      child.stderr.setEncoding('utf8').on('data', (text: string) => (written.stderr += text));
      child.on('error', fail);
      child.on('close', (status) => settle({ status, ...written }));
    });
}

async function wholeCheck(folder: string, run: Run): Promise<Comparison[]> {
  const stdout = textOf(folder, 'expected-check.json');
  if (stdout === undefined) return [];
  const { invalidFiles = 0, invalidIndexes = 0 } = (JSON.parse(stdout) as CheckAnswer).result.summary;
  const stderr = textOf(folder, 'expected-check-stderr.txt') ?? '';
  const expected = { status: invalidFiles + invalidIndexes > 0 ? 1 : 0, stdout, stderr };
  return [{ invocation: 'check', expected, actual: await run(folder, []) }];
}

async function audit(folder: string, run: Run): Promise<Comparison[]> {
  const stdout = textOf(folder, 'expected-audit.json');
  if (stdout === undefined) return [];
  return [{ invocation: 'audit', expected: { status: 0, stdout, stderr: '' }, actual: await run(folder, ['audit']) }];
}

function queries(folder: string, run: Run): Promise<Comparison[]> {
  const answers = Object.entries(jsonOf<Record<string, unknown>>(folder, 'expected-query.json') ?? {});
  return Promise.all(
    answers.map(async ([path, answer]) => ({
      invocation: `query ${path}`,
      expected: { status: 0, stdout: printed(answer), stderr: '' },
      actual: await run(folder, ['query', path]),
    })),
  );
}

function listedInvocations(folder: string, run: Run): Promise<Comparison[]> {
  const lists = readdirSync(folder)
    .filter((file) => EXPECTED_FILE.test(file))
    .map((file) => jsonOf<unknown>(folder, file))
    .filter((list) => Array.isArray(list)) as ListedInvocation[][];
  return Promise.all(
    lists.flat().map(async ({ name, args, code, stdout, stderr }) => {
      const outcome = await run(folder, args);
      const saysUsage = stderr === 'usage' && USAGE.test(outcome.stderr);
      return {
        invocation: name,
        expected: { status: code, stdout: typeof stdout === 'string' ? stdout : printed(stdout), stderr },
        actual: { ...outcome, stderr: saysUsage ? 'usage' : outcome.stderr },
      };
    }),
  );
}

async function scopedChecks(folder: string, run: Run): Promise<Comparison[]> {
  const lists = jsonOf<Record<string, string[]>>(folder, 'expected-governance.json') ?? {};
  const scopes = Object.entries(lists).filter(([, paths]) => paths.length > 0);
  return Promise.all(
    scopes.map(async ([governance, paths]) => {
      const { stdout } = await run(folder, ['check', ...paths]);
      const { governedFiles, invalidFiles } = (JSON.parse(stdout) as CheckAnswer).result.summary;
      const governedFileCount = governance === 'governed' ? paths.length : 0;
      return {
        invocation: `check of the ${governance} files`,
        expected: { governedFiles: governedFileCount, invalidFiles: 0 },
        actual: { governedFiles, invalidFiles },
      };
    }),
  );
}

async function secondIndex(
  copy: string,
  run: Run,
  { written = [], unchanged = [] }: IndexCase['response']['result'],
): Promise<Comparison> {
  const tree = filesUnder(copy);
  const { status, stdout } = await run(copy, ['index']);
  const { result } = JSON.parse(stdout) as IndexCase['response'];
  return {
    invocation: 'index a second time',
    expected: { status: 0, written: [], unchanged: [...unchanged, ...written].toSorted(), tree },
    actual: { status, written: result.written, unchanged: result.unchanged?.toSorted(), tree: filesUnder(copy) },
  };
}

async function index(folder: string, run: Run, copy: string): Promise<Comparison[]> {
  const frozen = jsonOf<IndexCase>(folder, 'expected-index.json');
  if (frozen === undefined) return [];
  const { code, response, stderr = '' } = frozen;
  const overlay = join(folder, WRITTEN_BY_INDEX);
  const tree = { ...filesUnder(folder), ...(existsSync(overlay) ? filesUnder(overlay) : {}) };
  cpSync(folder, copy, { recursive: true, verbatimSymlinks: true });
  const outcome = await run(copy, ['index']);
  const first = {
    invocation: 'index',
    expected: { status: code, stdout: printed(response), stderr, tree },
    actual: { ...outcome, tree: filesUnder(copy) },
  };
  return code === 0 ? [first, await secondIndex(copy, run, response.result)] : [first];
}

export async function acceptedAnswers(name: string): Promise<Comparison[]> {
  const folder = join(FIXTURES, name);
  const run = isolatedRun();
  const copy = temporaryFolder();
  const comparisons = await Promise.all([
    wholeCheck(folder, run),
    audit(folder, run),
    queries(folder, run),
    listedInvocations(folder, run),
    scopedChecks(folder, run),
    index(folder, run, copy),
  ]);
  return comparisons.flat();
}

export async function rejectedAnswer(name: string): Promise<{ expected: unknown; actual: unknown }> {
  const folder = join(FIXTURES, name);
  const outcome = await isolatedRun()(folder, []);
  const { result } = JSON.parse(outcome.stdout) as { result: unknown };
  return {
    expected: {
      status: 2,
      stdout: textOf(folder, 'expected-check-response.json'),
      stderr: '',
      result: jsonOf(folder, 'expected-rejection.json'),
    },
    actual: { ...outcome, result },
  };
}
