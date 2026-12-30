import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { commandLine, git, isolatedEnvironment, REPOSITORY, temporaryFolder, type Variables } from './hancrafted.ts';
import { apply, type Layer, type Tree, treeOf } from './layers.ts';
import { copyRepository } from './repository.ts';
import { linesInAnyOrder, withOpenText } from './open-text.ts';

export type Block = 'success' | 'failure' | 'edge';

export type Setup = (project: string) => Variables | void;

export interface Support {
  readonly setups?: Readonly<Record<string, Setup>>;
  readonly observe?: (project: string) => Tree;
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
  readonly lines?: 'in any order';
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
  readonly expected: Answer;
  readonly observe: (project: string) => Tree;
}

const REQUIRED_KEYS = ['title', 'run', 'exit'];
const KEYS = [...REQUIRED_KEYS, 'in', 'git', 'setup', 'env', 'lines', 'input', 'output'];
const CONTENT_KEYS = ['projects', 'copies', 'links', 'removes'];
const ENTRIES = ['case.yaml', 'input', 'output', 'stdin.txt', 'stdout.txt', 'stderr.txt'];
const THIS_REPOSITORY = 'this repository';
const SYSTEM_TOOLS = '/usr/bin:/bin';
const HANG_LIMIT = { timeout: 110_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 } as const;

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

export function casesOf(suite: string, block: Block, group = ''): Case[] {
  const root = join(REPOSITORY, suite, 'cases', group, block);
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

const filledIn = (text: string, project: string): string =>
  text
    .replaceAll('{{project}}', project)
    .replaceAll('{{PATH}}', SYSTEM_TOOLS)
    .replaceAll('{{node}}', dirname(process.execPath));

function fill(root: string, { suite, folder }: Case, { projects = [], ...layer }: Contents): void {
  for (const name of projects)
    if (name === THIS_REPOSITORY) copyRepository(root);
    else apply(root, sharedProject(suite, name));
  apply(root, { ...layer, folder });
}

function expectedTree(state: Tree, testCase: Case, { removes = [], ...output }: Contents): Tree {
  const written = temporaryFolder();
  fill(written, { ...testCase, folder: join(testCase.folder, 'output') }, output);
  const before = Object.entries(state);
  const isUnder = (gone: string, path: string): boolean => path === gone || path.startsWith(`${gone}/`);
  const absent = removes.filter((gone) => !before.some(([path]) => isUnder(gone, path)));
  if (absent.length > 0) throw new Error(`${testCase.folder}: output removes ${absent.join()}, not in the input`);
  const kept = before.filter(([path]) => !removes.some((gone) => isUnder(gone, path)));
  return { ...Object.fromEntries(kept), ...treeOf(written) };
}

function setUp(project: string, { setup }: CaseFile, setups: Support['setups'] = {}): Variables {
  if (setup === undefined) return {};
  if (!(setup in setups)) throw new Error(`the suite has no setup ${setup}`);
  return setups[setup](project) ?? {};
}

export function prepare(testCase: Case, { setups, observe = () => ({}) }: Support = {}): Prepared {
  const { folder } = testCase;
  const file = caseFileIn(folder);
  const project = temporaryFolder();
  if (file.git !== false) git(project, 'init', '--quiet', '--initial-branch=main');
  fill(project, { ...testCase, folder: join(folder, 'input') }, file.input ?? {});
  const env = setUp(project, file, setups);
  const [input, stdout, stderr] = ['stdin.txt', 'stdout.txt', 'stderr.txt'].map((name) =>
    filledIn(textIn(folder, name), project),
  );
  const state = { ...treeOf(project), ...observe(project) };
  const files = Object.entries(expectedTree(state, testCase, file.output ?? {}));
  const own = Object.entries(file.env ?? {}).map(([name, value]) => [name, filledIn(value, project)]);
  return {
    project,
    case: file,
    input,
    observe,
    env: { ...env, ...Object.fromEntries(own) },
    expected: {
      exit: file.exit,
      stdout,
      stderr,
      files: Object.fromEntries(files.map(([path, text]) => [path, filledIn(text, project)])),
    },
  };
}

const programOf = (words: readonly string[]): [string, readonly string[]] =>
  words[0] === 'hancrafted' ? commandLine(...words.slice(1)) : [words[0], words.slice(1)];

export function answerOf({ project, case: file, input, env, expected, observe }: Prepared): Answer {
  const words = typeof file.run === 'string' ? file.run.split(' ') : file.run;
  const [program, args] = programOf(words.map((word) => filledIn(word, project)));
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
  return {
    exit: outcome.status,
    stdout: shown(outcome.stdout, expected.stdout),
    stderr: shown(outcome.stderr, expected.stderr),
    files: Object.fromEntries(files.map(([path, text]) => [path, withOpenText(text, expected.files[path] ?? '')])),
  };
}
