import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { git, type Outcome, runHancrafted, temporaryFolder } from '../suites/acceptance/support/hancrafted.ts';
import { apply, type Layer, type Tree, treeOf } from './layers.ts';

export type Block = 'success' | 'failure' | 'edge';

export type Setup = (project: string) => void;

interface Contents extends Layer {
  readonly projects?: readonly string[];
}

interface CaseFile {
  readonly title: string;
  readonly run: string;
  readonly exit: number;
  readonly in?: string;
  readonly git?: boolean;
  readonly setup?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly input?: Contents;
  readonly output?: Contents;
}

export interface Answer extends Outcome {
  readonly files: Tree;
}

export interface Case {
  readonly title: string;
  readonly suite: string;
  readonly folder: string;
}

export interface Prepared {
  readonly project: string;
  readonly case: CaseFile;
  readonly expected: Answer;
}

const REQUIRED_KEYS = ['title', 'run', 'exit'];
const KEYS = [...REQUIRED_KEYS, 'in', 'git', 'setup', 'env', 'input', 'output'];
const CONTENT_KEYS = ['projects', 'copies', 'links', 'removes'];
const ENTRIES = ['case.yaml', 'input', 'output', 'stdout.txt', 'stderr.txt'];
const ANY_TEXT = '{{any}}';
const SYSTEM_TOOLS = '/usr/bin:/bin';

const unknownKeys = (part: string, value: object | undefined, known: readonly string[]): string[] =>
  Object.keys(value ?? {}).flatMap((key) => (known.includes(key) ? [] : [`${part} has the unknown key ${key}`]));

function caseFileIn(folder: string): CaseFile {
  const file = parse(readFileSync(join(folder, 'case.yaml'), 'utf8')) as CaseFile;
  const problems = [
    ...REQUIRED_KEYS.filter((key) => !(key in file)).map((key) => `case.yaml needs ${key}`),
    ...unknownKeys('case.yaml', file, KEYS),
    ...unknownKeys('input', file.input, CONTENT_KEYS),
    ...unknownKeys('output', file.output, CONTENT_KEYS),
    ...readdirSync(folder).flatMap((name) => (ENTRIES.includes(name) ? [] : [`${name} is no part of a case`])),
  ];
  if (problems.length > 0) throw new Error(`${folder}: ${problems.join('; ')}`);
  return file;
}

export function casesOf(suite: string, block: Block): Case[] {
  const root = join(process.cwd(), suite, 'cases', block);
  return readdirSync(root).map((name) => {
    const folder = join(root, name);
    return { title: `${name}: ${caseFileIn(folder).title}`, suite: join(process.cwd(), suite), folder };
  });
}

function sharedProject(suite: string, name: string): Layer {
  const folder = join(suite, 'projects', name);
  return { ...(parse(readFileSync(join(folder, 'project.yaml'), 'utf8')) as Layer), folder: join(folder, 'files') };
}

const textIn = (folder: string, name: string): string =>
  existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : '';

const filledIn = (text: string, project: string): string =>
  text.replaceAll('{{project}}', project).replaceAll('{{PATH}}', SYSTEM_TOOLS);

function fill(root: string, { suite, folder }: Case, { projects = [], ...layer }: Contents): void {
  for (const name of projects) apply(root, sharedProject(suite, name));
  apply(root, { ...layer, folder });
}

function expectedTree(project: string, testCase: Case, { removes = [], ...output }: Contents): Tree {
  const written = temporaryFolder();
  fill(written, { ...testCase, folder: join(testCase.folder, 'output') }, output);
  const before = Object.entries(treeOf(project));
  const isRemoved = (path: string): boolean => removes.some((gone) => path === gone || path.startsWith(`${gone}/`));
  for (const gone of removes)
    if (!before.some(([path]) => path === gone || path.startsWith(`${gone}/`)))
      throw new Error(`${testCase.folder}: output removes ${gone}, which the input does not hold`);
  return { ...Object.fromEntries(before.filter(([path]) => !isRemoved(path))), ...treeOf(written) };
}

export function prepare(testCase: Case, setups: Readonly<Record<string, Setup>> = {}): Prepared {
  const { folder } = testCase;
  const file = caseFileIn(folder);
  const project = temporaryFolder();
  if (file.git !== false) git(project, 'init', '--quiet', '--initial-branch=main');
  fill(project, { ...testCase, folder: join(folder, 'input') }, file.input ?? {});
  if (file.setup !== undefined) {
    if (!(file.setup in setups)) throw new Error(`${folder}: the suite has no setup ${file.setup}`);
    setups[file.setup](project);
  }
  const files = expectedTree(project, testCase, file.output ?? {});
  const [stdout, stderr] = ['stdout.txt', 'stderr.txt'].map((name) => filledIn(textIn(folder, name), project));
  return { project, case: file, expected: { status: file.exit, stdout, stderr, files } };
}

export function answerOf({ project, case: file, expected }: Prepared): Answer {
  const env = Object.entries(file.env ?? {}).map(([name, value]) => [name, filledIn(value, project)]);
  const [command, ...args] = file.run.split(' ');
  if (command !== 'hancrafted') throw new Error(`run must start with hancrafted: ${file.run}`);
  const outcome = runHancrafted(args, {
    cwd: join(project, file.in ?? ''),
    env: { PATH: SYSTEM_TOOLS, ...Object.fromEntries(env) },
  });
  return {
    status: outcome.status,
    stdout: withOpenLines(outcome.stdout, expected.stdout),
    stderr: withOpenLines(outcome.stderr, expected.stderr),
    files: treeOf(project),
  };
}

function lineWithAny(actual: string, expected: string): string {
  const [before, after = ''] = expected.split(ANY_TEXT);
  const isMatch = actual.length >= before.length + after.length && actual.startsWith(before) && actual.endsWith(after);
  return isMatch ? expected : actual;
}

function withOpenLines(actual: string, expected: string): string {
  const lines = expected.split('\n');
  return actual
    .split('\n')
    .map((line, index) => (lines[index]?.includes(ANY_TEXT) ? lineWithAny(line, lines[index]) : line))
    .join('\n');
}
