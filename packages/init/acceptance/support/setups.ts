import { chmodSync, cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { answerOf, prepare, type Setup, type Support } from '../../../../tooling/acceptance/cases.ts';
import {
  CONFIG_FILE,
  git,
  REPOSITORY,
  runHancrafted,
  temporaryFolder,
  type Variables,
  writeFiles,
} from '../../../../tooling/acceptance/hancrafted.ts';
import { keptProject } from './kept-projects.ts';
import { observe, showGeneratedTextsInFull } from './observe.ts';
import { standIns } from './stand-ins.ts';

const SUITE = join(REPOSITORY, 'packages/init/acceptance');
const MANIFEST = '.hancrafted/manifest.json';
const FORMAT_CONFIG = '.oxfmtrc.json';
const MERGED = [CONFIG_FILE, 'package.json'];
const FIRST_VALUE = "hancraftedVersion: '";

function commitAll(project: string): void {
  git(project, 'add', '--all');
  if (git(project, 'status', '--porcelain') !== '') git(project, 'commit', '--quiet', '--message', 'state');
}

function edit(project: string, path: string, change: (text: string) => string): void {
  const text = readFileSync(join(project, path), 'utf8');
  const changed = change(text);
  if (changed === text) throw new Error(`the setup changes nothing in ${path}`);
  writeFileSync(join(project, path), changed);
}

const withCrlf = (text: string): string => text.replaceAll('\n', '\r\n');

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const merged = (base: Json, changes: Json): Json => ({
  ...base,
  ...Object.fromEntries(
    Object.entries(changes).map(([key, value]) => {
      const present = base[key];
      return [key, isObject(present) && isObject(value) ? merged(present, value) : value];
    }),
  ),
});

export const withValues = (text: string, changes: Json): string =>
  stringify(merged(parse(text) as Json, changes), { lineWidth: 0 });

function mergeInto(target: string, source: string): void {
  if (basename(target) === CONFIG_FILE) {
    const changes = parse(readFileSync(source, 'utf8')) as Json;
    writeFileSync(target, withValues(readFileSync(target, 'utf8'), changes));
    return;
  }
  const [base, changes] = [target, source].map((file) => JSON.parse(readFileSync(file, 'utf8')) as Json);
  writeFileSync(target, `${JSON.stringify(merged(base, changes), null, 2)}\n`);
}

function moveAside(project: string): string {
  const aside = temporaryFolder();
  for (const name of readdirSync(project)) {
    if (name !== '.git') cpSync(join(project, name), join(aside, name), { recursive: true, verbatimSymlinks: true });
    rmSync(join(project, name), { recursive: true });
  }
  return aside;
}

function putOnTop(project: string, input: string): void {
  for (const path of MERGED.filter((file) => existsSync(join(input, file)) && existsSync(join(project, file)))) {
    mergeInto(join(project, path), join(input, path));
    rmSync(join(input, path));
  }
  cpSync(input, project, { recursive: true, verbatimSymlinks: true });
}

function runOf(path: string): string {
  const folder = join(SUITE, 'cases', path);
  const prepared = prepare({ title: basename(folder), suite: SUITE, folder }, support);
  const { exit, stderr } = answerOf(prepared);
  if (exit !== prepared.expected.exit) throw new Error(`${path} exited ${exit}: ${stderr}`);
  return prepared.project;
}

const leftBy = (path: string): string => keptProject(path, () => runOf(path));

const after =
  (path: string): Setup =>
  (project) => {
    const input = moveAside(project);
    cpSync(leftBy(path), project, { recursive: true, verbatimSymlinks: true });
    commitAll(project);
    putOnTop(project, input);
    commitAll(project);
    return standIns(project);
  };

const SHARED_CASE = 'init/success/sets-up-the-chosen-integrations';

const setUp = after(SHARED_CASE);

const setUpWith =
  (change: (project: string) => void): Setup =>
  (project) => {
    const variables = setUp(project);
    change(project);
    return variables;
  };

const setUpAnd = (change: (project: string) => void): Setup =>
  setUpWith((project) => {
    change(project);
    commitAll(project);
  });

function husky(project: string): Variables {
  const app = join(project, 'app');
  writeFiles(app, { 'package.json': '{ "name": "app" }\n' });
  commitAll(project);
  const { status, stderr } = runHancrafted(['init', '--integrations=husky'], { cwd: app, env: standIns(project) });
  if (status !== 0) throw new Error(`init exited ${status}: ${stderr}`);
  commitAll(project);
  git(project, 'config', '--unset', 'core.hooksPath');
  return standIns(project);
}

const committedAnd =
  (change: (project: string) => void): Setup =>
  (project) => {
    commitAll(project);
    change(project);
    return standIns(project);
  };

const WITHOUT_LABELS = 'init/edge/no-access-to-github';

const NOTE = { 'note.txt': 'not committed\n' };

const CONTINUED_CASES = [
  WITHOUT_LABELS,
  'init/success/installs-the-skills',
  'init/success/keep-writes-the-rest',
  'update/success/adopt-force',
  'update/success/adopt-keep',
  'update/success/keep',
  'update/success/replaces-an-outdated-file',
];

const ORIGIN = ['remote', 'add', 'origin'];

const projectOf = (path: string): string => `the project that the case ${path} leaves`;

const SET_UP = projectOf(SHARED_CASE);

const ON_TOP = 'then the input on top (package.json and hancrafted.config.yaml merged)';

const setups: Readonly<Record<string, Setup>> = {
  'no commit': standIns,
  committed: committedAnd(() => {}),
  'committed, then the ignored file secret/key': committedAnd((project) =>
    writeFiles(project, { 'secret/key': 'ignored by git\n' }),
  ),
  'committed, package.json readable by its owner only': committedAnd((project) =>
    chmodSync(join(project, 'package.json'), 0o600),
  ),
  'committed, then README.md edited': committedAnd((project) =>
    writeFiles(project, { 'README.md': 'not committed\n' }),
  ),
  'committed, git runs the hooks in .githooks': committedAnd((project) => {
    git(project, 'config', 'core.hooksPath', '.githooks');
  }),
  'committed, origin on github.com with the default branch trunk': committedAnd((project) => {
    git(project, ...ORIGIN, 'https://github.com/example/project.git');
    git(project, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
  }),
  'committed, core.commentChar set to the number sign': committedAnd((project) => {
    git(project, 'config', 'core.commentChar', '#');
  }),
  'committed, .npmrc with CRLF line endings': (project) => {
    edit(project, '.npmrc', withCrlf);
    return committedAnd(() => {})(project);
  },
  'committed, every generated text shown in full': committedAnd(showGeneratedTextsInFull),
  'committed, origin on gitlab.com': committedAnd((project) => {
    git(project, ...ORIGIN, 'https://gitlab.com/example/project.git');
  }),
  'committed, a folder for the render that holds mine.txt': committedAnd((project) =>
    writeFiles(`${project}-rendered`, { 'mine.txt': 'mine\n' }),
  ),
  [`${SET_UP}, ${ON_TOP}`]: setUp,
  [`${SET_UP}, ${ON_TOP}, then an uncommitted note.txt`]: setUpWith((project) => writeFiles(project, NOTE)),
  [`${SET_UP}, ${ON_TOP}, then .git deleted`]: setUpWith((project) =>
    rmSync(join(project, '.git'), { recursive: true }),
  ),
  [`${SET_UP}, then .oxfmtrc.json deleted`]: setUpAnd((project) => rmSync(join(project, FORMAT_CONFIG))),
  [`${SET_UP}, then .oxfmtrc.json with CRLF line endings`]: setUpAnd((project) =>
    edit(project, FORMAT_CONFIG, withCrlf),
  ),
  [`${SET_UP}, then hancrafted.config.yaml cut off inside its first value`]: setUpAnd((project) =>
    edit(project, CONFIG_FILE, (text) => text.slice(0, text.indexOf(FIRST_VALUE) + FIRST_VALUE.length)),
  ),
  [`${SET_UP}, ${ON_TOP}, then own text around the block in AGENTS.md`]: setUpAnd((project) =>
    edit(project, 'AGENTS.md', (text) => `# Our guide\n\n${text}\nAsk Kim first.\n`),
  ),
  [`${SET_UP}, then an own line in the block of AGENTS.md`]: setUpAnd((project) =>
    edit(project, 'AGENTS.md', (text) => text.replace('\n', '\n\nOur own rule.\n')),
  ),
  [`${SET_UP}, ${ON_TOP}, then the manifest and ci.yml deleted`]: setUpAnd((project) => {
    for (const path of ['.hancrafted', '.github']) rmSync(join(project, path), { recursive: true });
  }),
  [`${SET_UP}, ${ON_TOP}, then the ignored paths of evals added to .gitignore`]: setUpAnd((project) =>
    edit(project, '.gitignore', (text) => `${text}evals/.promptfoo/\nevals/skills/*/results/\n`),
  ),
  [`${SET_UP}, then CLAUDE.md deleted`]: setUpAnd((project) => rmSync(join(project, 'CLAUDE.md'))),
  [`${SET_UP}, then the manifest changed to one that hancrafted 0.1.0 wrote`]: setUpAnd((project) =>
    edit(project, MANIFEST, (text) => text.replace(/"writer": "[^"]*"/, '"writer": "0.1.0"')),
  ),
  [`${projectOf(WITHOUT_LABELS)}, then an uncommitted note.txt`]: (project) => {
    const variables = after(WITHOUT_LABELS)(project);
    writeFiles(project, NOTE);
    return variables;
  },
  'husky set up in the folder app, and git does not run its hooks': husky,
  ...Object.fromEntries(CONTINUED_CASES.map((path) => [`${projectOf(path)}, ${ON_TOP}`, after(path)])),
};

export const support: Support = { setups, observe };
