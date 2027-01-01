import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { commandLine, git, isolatedEnvironment, REPOSITORY, temporaryFolder, type Variables } from './hancrafted.ts';
import { apply, type Layer, type Tree, treeOf } from './layers.ts';
import { copyRepository } from './repository.ts';
import { linesInAnyOrder, withOpenText } from './open-text.ts';
import { filledIn, filledInCompletely, refuseUndefinedWords } from './words.ts';

export type Block = 'success' | 'failure' | 'edge';

export type Setup = (project: string) => Variables | void;

export interface Support {
  readonly setups?: Readonly<Record<string, Setup>>;
  readonly observe?: (project: string) => Tree;
  readonly words?: (project: string) => Variables;
}

interface Contents extends Layer {
  readonly projects?: readonly string[];
}

interface CaseFile {
  readonly title: string;
  readonly run: string | readonly string[];
  readonly exit: number;
  readonly in?: string;
  readonly git?: boolean;
  readonly setup?: string;
  readonly env?: Variables;
  readonly lines?: typeof ANY_ORDER;
  readonly input?: Contents;
  readonly output?: Contents;
}

export interface Answer {
  readonly exit: number | null;
  readonly stdout: string;
  readonly stderr: string;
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
  readonly input: string;
  readonly env: Variables;
  readonly words: Variables;
  readonly expected: Answer;
  readonly written: Tree;
  readonly observe: (project: string) => Tree;
}

const BLOCKS: readonly string[] = ['success', 'failure', 'edge'] satisfies readonly Block[];
const REQUIRED_KEYS = ['title', 'run', 'exit'];
const KEYS = [...REQUIRED_KEYS, 'in', 'git', 'setup', 'env', 'lines', 'input', 'output'];
const CONTENT_KEYS = ['projects', 'copies', 'links', 'removes'];
const ENTRIES = ['case.yaml', 'input', 'output', 'stdin.txt', 'stdout.txt', 'stderr.txt'];
const ANY_ORDER = 'in any order';
const THIS_REPOSITORY = 'this repository';
export const SYSTEM_TOOLS = '/usr/bin:/bin';
const HANG_LIMIT = { timeout: 110_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 } as const;

const unknownKeys = (part: string, value: object | undefined, known: readonly string[]): string[] =>
  Object.keys(value ?? {}).flatMap((key) => (known.includes(key) ? [] : [`${part} has the unknown key ${key}`]));

function caseFileIn(folder: string): CaseFile {
  const file = parse(readFileSync(join(folder, 'case.yaml'), 'utf8')) as CaseFile;
  const problems = [
    ...REQUIRED_KEYS.filter((key) => !(key in file)).map((key) => `case.yaml needs ${key}`),
    ...unknownKeys('case.yaml', file, KEYS),
    ...('lines' in file && file.lines !== ANY_ORDER ? [`lines must be "${ANY_ORDER}"`] : []),
    ...unknownKeys('input', file.input, CONTENT_KEYS),
    ...unknownKeys('output', file.output, CONTENT_KEYS),
    ...readdirSync(folder).flatMap((name) => (ENTRIES.includes(name) ? [] : [`${name} is no part of a case`])),
  ];
  if (problems.length > 0) throw new Error(`${folder}: ${problems.join('; ')}`);
  return file;
}

export function refuseStrayFolders(cases: string): void {
  const outsideTheBlocks = (folder: string) => readdirSync(folder).filter((name) => !BLOCKS.includes(name));
  const stray = outsideTheBlocks(cases).flatMap((group) =>
    outsideTheBlocks(join(cases, group)).map((name) => `${group}/${name}`),
  );
  if (stray.length > 0) throw new Error(`${cases}: ${stray.join()} is in none of the folders ${BLOCKS.join()}`);
}

export function casesOf(suite: string, block: Block, group = ''): Case[] {
  const cases = join(REPOSITORY, suite, 'cases');
  refuseStrayFolders(cases);
  const root = join(cases, group, block);
  return readdirSync(root).map((name) => {
    const folder = join(root, name);
    return { title: `${name}: ${caseFileIn(folder).title}`, suite: join(REPOSITORY, suite), folder };
  });
}

function sharedProject(suite: string, name: string): Layer {
  const folder = join(suite, 'projects', name);
  const file = join(folder, 'project.yaml');
  const layer = existsSync(file) ? (parse(readFileSync(file, 'utf8')) as Layer) : {};
  const problems = unknownKeys('project.yaml', layer, CONTENT_KEYS);
  if (!existsSync(folder) || problems.length > 0) throw new Error(`${folder}: ${problems.join('; ') || 'is missing'}`);
  return { ...layer, folder: join(folder, 'files') };
}

const textIn = (folder: string, name: string): string =>
  existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : '';

const wordsFor = (project: string, own: Support['words']): Variables => ({
  ...own?.(project),
  project,
  PATH: SYSTEM_TOOLS,
  node: dirname(process.execPath),
});

function fill(root: string, { suite, folder }: Case, { projects = [], ...layer }: Contents): void {
  for (const name of projects)
    if (name === THIS_REPOSITORY) copyRepository(root);
    else apply(root, sharedProject(suite, name));
  apply(root, { ...layer, folder });
}

function writtenTree(words: Variables, testCase: Case, { removes: _removes, ...output }: Contents): Tree {
  const written = temporaryFolder();
  fill(written, { ...testCase, folder: join(testCase.folder, 'output') }, output);
  const files = Object.entries(treeOf(written));
  return Object.fromEntries(files.map(([path, text]) => [path, filledIn(text, words)]));
}

function keptTree(state: Tree, testCase: Case, { removes = [] }: Contents): Tree {
  const before = Object.entries(state);
  const isUnder = (gone: string, path: string): boolean => path === gone || path.startsWith(`${gone}/`);
  const absent = removes.filter((gone) => !before.some(([path]) => isUnder(gone, path)));
  if (absent.length > 0) throw new Error(`${testCase.folder}: output removes ${absent.join()}, not in the input`);
  return Object.fromEntries(before.filter(([path]) => !removes.some((gone) => isUnder(gone, path))));
}

function setUp(project: string, { setup }: CaseFile, setups: Support['setups'] = {}): Variables {
  if (setup === undefined) return {};
  if (!(setup in setups)) throw new Error(`the suite has no setup ${setup}`);
  return setups[setup](project) ?? {};
}

export function prepare(testCase: Case, { setups, observe = () => ({}), words: own }: Support = {}): Prepared {
  const { folder } = testCase;
  const file = caseFileIn(folder);
  const project = temporaryFolder();
  if (file.git !== false) git(project, 'init', '--quiet', '--initial-branch=main');
  fill(project, { ...testCase, folder: join(folder, 'input') }, file.input ?? {});
  const env = setUp(project, file, setups);
  const words = wordsFor(project, own);
  const [input, stdout, stderr] = ['stdin.txt', 'stdout.txt', 'stderr.txt'].map((name) =>
    filledIn(textIn(folder, name), words),
  );
  const state = { ...treeOf(project), ...observe(project) };
  const output = file.output ?? {};
  const written = writtenTree(words, testCase, output);
  const variables = Object.entries(file.env ?? {}).map(([name, value]) => [name, filledInCompletely(value, words)]);
  return {
    project,
    case: file,
    input,
    observe,
    words,
    env: { ...env, ...Object.fromEntries(variables) },
    expected: { exit: file.exit, stdout, stderr, files: { ...keptTree(state, testCase, output), ...written } },
    written,
  };
}

const programOf = (words: readonly string[]): [string, readonly string[]] =>
  words[0] === 'hancrafted' ? commandLine(...words.slice(1)) : [words[0], words.slice(1)];

export function answerOf({ project, case: file, input, env, words, expected, written, observe }: Prepared): Answer {
  const command = typeof file.run === 'string' ? file.run.split(' ') : file.run;
  const [program, args] = programOf(command.map((part) => filledInCompletely(part, words)));
  const outcome = spawnSync(program, [...args], {
    cwd: join(project, file.in ?? ''),
    env: isolatedEnvironment({ PATH: SYSTEM_TOOLS, ...env }),
    encoding: 'utf8',
    input,
    ...HANG_LIMIT,
  });
  if (outcome.error !== undefined) throw outcome.error;
  const shown = file.lines === undefined ? withOpenText : linesInAnyOrder;
  const files = Object.entries({ ...treeOf(project), ...observe(project) });
  refuseUndefinedWords(expected.stdout, outcome.stdout);
  refuseUndefinedWords(expected.stderr, outcome.stderr);
  for (const [path, text] of files) refuseUndefinedWords(written[path] ?? '', text);
  return {
    exit: outcome.status,
    stdout: shown(outcome.stdout, expected.stdout),
    stderr: shown(outcome.stderr, expected.stderr),
    files: Object.fromEntries(files.map(([path, text]) => [path, withOpenText(text, written[path] ?? '')])),
  };
}
