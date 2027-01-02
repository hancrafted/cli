import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { type Approval, approvalsOf, isAcceptanceFile } from '../acceptance-lock.ts';
import { NEW_FILE, newMarkdownAnswer, OLD_FILE, withNewNames } from './markdown-answer.ts';
import { isOldMarkdownConfig, newMarkdownConfig } from './markdown-config.ts';

const APPROVALS = 'scripts/acceptance-changes.json';
const APPROVED_IN = 'https://github.com/hancrafted/cli/pull/128#issuecomment-8270439839';
const APPROVED_LATER_IN = 'https://github.com/hancrafted/cli/issues/98#issuecomment-8291962384';
const APPROVED_LATER = [
  'packages/cli/acceptance/cases/run-records/',
  'packages/markdown/acceptance/cases/run-records/success/',
  'packages/verify/acceptance/cases/run-records/',
  'tooling/knowledge/acceptance/projects/skills/project.yaml',
];
const MOVED = [
  'markdown-harness.config.yaml',
  '.archgate/markdown-harness.config.yaml',
  'skills/*markdown-harness.config.yaml',
  'packages/evals/evals/harness/testing/skills/sample-skill/markdown-harness.config.yaml',
  'packages/markdown/fixtures/conformance',
  'packages/markdown/acceptance/cases',
  'packages/markdown/acceptance/projects',
  'packages/cli/acceptance/cases/success',
  'packages/cli/acceptance/cases/failure',
  'packages/cli/acceptance/cases/run-records',
  'packages/verify/acceptance/cases/run-records',
  'tooling/knowledge/acceptance',
  'tooling/gate/acceptance/cases/success/commands-of-gate',
];
const CONFIG_IN_INPUT = /\.ya?ml$/;
const TEXT_ABOUT_A_CONFIG = /\.(?:json|ya?ml|txt)$/;
const ABOUT_A_CASE = /^(?:case|project)\.yaml$/;

interface Changed {
  readonly path: string;
  readonly text: string | undefined;
}

const isRegularFile = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

const filesBelow = (paths: readonly string[]): string[] =>
  execFileSync('git', ['ls-files', '-z', '--', ...paths], { encoding: 'utf8' })
    .split('\0')
    .filter((path) => path !== '' && isRegularFile(path));

function newText(path: string, text: string): string {
  const name = basename(path);
  if (ABOUT_A_CASE.test(name)) return withNewNames(text);
  if (name === OLD_FILE || (CONFIG_IN_INPUT.test(name) && isOldMarkdownConfig(text)))
    return withNewNames(newMarkdownConfig(text));
  return TEXT_ABOUT_A_CONFIG.test(name) ? newMarkdownAnswer(text) : text;
}

function changesOf(path: string): readonly Changed[] {
  const text = readFileSync(path, 'utf8');
  const target = path.replaceAll(OLD_FILE, NEW_FILE);
  const written = newText(path, text);
  if (target === path) return written === text ? [] : [{ path, text: written }];
  const beside = existsSync(target) ? `${readFileSync(target, 'utf8')}\n` : '';
  return [
    { path, text: undefined },
    { path: target, text: `${beside}${written}` },
  ];
}

function write({ path, text }: Changed): void {
  if (text === undefined) return rmSync(path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const approvalOf = ({ path, text }: Changed): Approval => ({
  path,
  sha256: text === undefined ? 'removed' : createHash('sha256').update(text).digest('hex'),
  approvedIn: APPROVED_LATER.some((start) => path.startsWith(start)) ? APPROVED_LATER_IN : APPROVED_IN,
});

function approve(changes: readonly Changed[]): void {
  const approvals = new Map(approvalsOf(JSON.parse(readFileSync(APPROVALS, 'utf8'))).map((each) => [each.path, each]));
  const locked = changes.filter(({ path }) => isAcceptanceFile(path));
  for (const change of locked) approvals.set(change.path, approvalOf(change));
  writeFileSync(APPROVALS, `${JSON.stringify([...approvals.values()], null, 2)}\n`);
}

const changes = filesBelow(MOVED).flatMap(changesOf);
changes.filter(({ text }) => text === undefined).forEach(write);
changes.filter(({ text }) => text !== undefined).forEach(write);
approve(changes);
console.log(`${changes.length} files changed`);
