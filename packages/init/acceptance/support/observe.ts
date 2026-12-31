import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { parse } from 'yaml';
import { git, REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { type Tree, treeOf } from '../../../../tooling/acceptance/layers.ts';
import { toolCalls } from './stand-ins.ts';

const labelIn = (file: string): string =>
  readFileSync(join(REPOSITORY, 'packages/init/acceptance/support', file), 'utf8');

const LABEL = labelIn('generated.txt');
const LABEL_OF_A_CHANGE = labelIn('generated-anew.txt');
const CI_WORKFLOW = '.github/workflows/ci.yml';
const GENERATED = [
  '.archgate/config.json',
  '.archgate/markdown-harness.config.yaml',
  '.fallowrc.json',
  '.github/dependabot.yml',
  CI_WORKFLOW,
  '.github/workflows/eval.yml',
  '.github/workflows/nightly.yml',
  '.github/workflows/security.yml',
  '.hancrafted/manifest.json',
  '.husky/commit-msg (executable)',
  '.husky/pre-commit (executable)',
  '.husky/pre-push (executable)',
  '.lintstagedrc.json',
  '.oxlintrc.json',
  'CODING_STANDARDS.md',
  'docs/agents/domain.md',
  'docs/agents/grilling-voice.md',
  'docs/agents/issue-tracker.md',
  'docs/agents/triage-labels.md',
  'knip.json',
  'markdown-harness.config.yaml',
  'skills-lock.json',
  'vitest.build.config.ts',
  'vitest.config.ts',
  'vitest.live.config.ts',
  'vitest.live.setup.ts',
  'vitest.mutation.config.ts',
  'vitest.setup.ts',
  'vitest.slow.config.ts',
  'vitest.timeout-scale.ts',
];
const GENERATED_FOLDERS = ['evals/', 'skills/example/'];
const OF_EVERY_REPOSITORY =
  /^core\.(?:repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks)=/;

const firstTexts = new Map<string, Tree>();

const isGenerated = (path: string): boolean =>
  GENERATED.includes(path) || GENERATED_FOLDERS.some((folder) => path.startsWith(folder));

function workflowBranches(text: string): string {
  const { on } = parse(text) as { on: { push: { branches: readonly string[] } } };
  return `runs on a push to ${on.push.branches.join()}\n`;
}

function shown(path: string, text: string, first: string | undefined): string {
  if (text.trim() === '') return text;
  const label = first === undefined || first === text ? LABEL : LABEL_OF_A_CHANGE;
  return `${label}${path === CI_WORKFLOW ? workflowBranches(text) : ''}`;
}

function generatedFiles(project: string): Tree {
  const texts = Object.fromEntries(Object.entries(treeOf(project)).filter(([path]) => isGenerated(path)));
  const first = firstTexts.get(project) ?? texts;
  firstTexts.set(project, first);
  return Object.fromEntries(Object.entries(texts).map(([path, text]) => [path, shown(path, text, first[path])]));
}

function gitSettings(project: string): string {
  if (!existsSync(join(project, '.git'))) return 'no repository\n';
  const settings = git(project, 'config', '--local', '--list').split('\n');
  return ['a repository', ...settings.filter((line) => line !== '' && !OF_EVERY_REPOSITORY.test(line)), ''].join('\n');
}

const privateFiles = (project: string): string =>
  Object.keys(treeOf(project))
    .filter((path) => existsSync(join(project, path)) && (statSync(join(project, path)).mode & 0o077) === 0)
    .map((path) => `${path}\n`)
    .join('');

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
    'rendered/files.txt': renderedFiles(target, { files }),
    'rendered/ci.txt': workflowBranches(target[CI_WORKFLOW] ?? ''),
    'rendered/report-without-files.json': `${JSON.stringify(report, null, 2)}\n`,
  };
}

export const observe = (project: string): Tree => ({
  ...generatedFiles(project),
  ...rendered(project),
  'observed/tool-calls.txt': toolCalls(project),
  'observed/git-settings.txt': gitSettings(project),
  'observed/files-only-the-owner-reads.txt': privateFiles(project),
});
