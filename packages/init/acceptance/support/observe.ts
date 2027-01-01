import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { git, REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { type Tree, treeOf } from '../../../../tooling/acceptance/layers.ts';
import { inOneText, isGenerated, isOfTheEvals, LABEL, shownText, storedPath } from './generated-texts.ts';
import { toolCalls } from './stand-ins.ts';

const labelIn = (file: string): string =>
  readFileSync(join(REPOSITORY, 'packages/init/acceptance/support', file), 'utf8');

const MANIFEST = '.hancrafted/manifest.json';
const MANIFEST_LABEL = labelIn('manifest.txt');
const LABEL_OF_A_CHANGED_MANIFEST = labelIn('manifest-changed.txt');
const OF_EVERY_REPOSITORY =
  /^core\.(?:repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks)=/;

const THIS_RELEASE = /'([^']+)'/.exec(
  readFileSync(join(REPOSITORY, 'packages/cli/src/lib/version.pure.ts'), 'utf8'),
)?.[1];

const firstManifests = new Map<string, string>();
const shownInFull = new Set<string>();

export const showGeneratedTextsInFull = (project: string): void => void shownInFull.add(project);

function writerOf(text: string): string | undefined {
  try {
    return (JSON.parse(text) as { writer?: string }).writer;
  } catch {
    return undefined;
  }
}

function manifest(project: string, tree: Tree): Tree {
  const text = tree[MANIFEST];
  const writer = writerOf(text ?? '');
  if (writer === undefined) return {};
  const first = firstManifests.get(project) ?? text;
  firstManifests.set(project, first);
  const label = first === text ? MANIFEST_LABEL : LABEL_OF_A_CHANGED_MANIFEST;
  return { [MANIFEST]: `${label}${writer === THIS_RELEASE ? '' : `its writer is hancrafted ${writer}\n`}` };
}

const generatedTexts = (tree: Tree): Tree =>
  Object.fromEntries(
    Object.entries(tree).flatMap(([path, text]) => (isGenerated(path) ? [[path, shownText(path, text)]] : [])),
  );

const crlfFiles = (tree: Tree): string[] =>
  Object.entries(tree).flatMap(([path, text]) => (text.includes('\r\n') ? [path] : []));

const withLf = (tree: Tree): Tree =>
  Object.fromEntries(crlfFiles(tree).map((path) => [path, tree[path].replaceAll('\r\n', '\n')]));

function emptyFolders(project: string, below = ''): string[] {
  const entries = readdirSync(join(project, below), { withFileTypes: true }).filter(({ name }) => name !== '.git');
  if (entries.length === 0 && below !== '') return [below];
  return entries.flatMap((entry) => (entry.isDirectory() ? emptyFolders(project, join(below, entry.name)) : []));
}

const listOf = (names: readonly string[]): string => names.map((name) => `${name}\n`).join('');

function gitSettings(project: string): string {
  if (!existsSync(join(project, '.git'))) return 'no repository\n';
  const settings = git(project, 'config', '--local', '--list').split('\n');
  return ['a repository', ...settings.filter((line) => line !== '' && !OF_EVERY_REPOSITORY.test(line)), ''].join('\n');
}

const privateFiles = (project: string, tree: Tree): string[] =>
  Object.keys(tree).filter(
    (path) => existsSync(join(project, path)) && (statSync(join(project, path)).mode & 0o077) === 0,
  );

interface Report {
  readonly files: readonly {
    readonly path: string;
    readonly owner: { readonly kind: string; readonly policy: string };
  }[];
}

function renderedFiles(target: Tree, { files }: Report): string {
  const ownersOf = (path: string): string[] =>
    files.filter((file) => file.path === path).map(({ owner }) => `${owner.kind} ${owner.policy}`);
  return Object.entries(target)
    .map(([path, text]) => {
      const owners = [...new Set(ownersOf(path.replace(' (executable)', '')))].join(', ');
      return `${path}${text.startsWith('link to ') ? ` ${text}` : ''}: ${owners}\n`;
    })
    .toSorted()
    .join('');
}

function renderedTexts(project: string, target: Tree): Tree {
  const texts = Object.entries(target).filter(([path]) => isGenerated(path));
  const [evals, others] = [true, false].map((ofTheEvals) =>
    texts.filter(([path]) => isOfTheEvals(path) === ofTheEvals),
  );
  const differing = texts.map(([path, text]) => [path, shownText(path, text)]).filter(([, text]) => text !== LABEL);
  const inFull = shownInFull.has(project);
  return {
    ...(inFull ? { 'rendered/evals.txt': inOneText(Object.fromEntries(evals)) } : {}),
    ...Object.fromEntries(
      (inFull ? others : differing).map(([path, text]) => [`rendered/target/${storedPath(path)}`, text]),
    ),
  };
}

function rendered(project: string): Tree {
  const folder = `${project}-rendered`;
  if (!existsSync(folder)) return {};
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  const { 'report.json': reportText, ...tree } = treeOf(folder);
  if (reportText === undefined)
    return Object.fromEntries(Object.entries(tree).map(([path, text]) => [`rendered/${path}`, text]));
  const { files, ...report } = JSON.parse(reportText) as Report;
  const target = treeOf(join(folder, 'target'));
  return {
    ...renderedTexts(project, target),
    'rendered/files.txt': renderedFiles(target, { files }),
    'rendered/report-without-files.json': `${JSON.stringify(report, null, 2)}\n`,
  };
}

export function observe(project: string): Tree {
  const tree = treeOf(project);
  return {
    ...withLf(tree),
    ...generatedTexts(tree),
    ...manifest(project, tree),
    ...rendered(project),
    'observed/tool-calls.txt': toolCalls(project),
    'observed/git-settings.txt': gitSettings(project),
    'observed/files-only-the-owner-reads.txt': listOf(privateFiles(project, tree)),
    'observed/files-with-crlf-line-endings.txt': listOf(crlfFiles(tree)),
    'observed/empty-folders.txt': listOf(emptyFolders(project)),
  };
}
