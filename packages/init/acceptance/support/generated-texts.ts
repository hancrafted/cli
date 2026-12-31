import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { type Tree, treeOf } from '../../../../tooling/acceptance/layers.ts';
import { lineDifference } from './line-difference.ts';

const SUITE = join(REPOSITORY, 'packages/init/acceptance');
export const LABEL = readFileSync(join(SUITE, 'support/generated.txt'), 'utf8');
const APPROVED_FOLDER = 'cases/render/success/renders/output/rendered';
const LEAST_SHARED_PART = 0.5;

export const isOfTheEvals = (path: string): boolean => path.startsWith('evals/');

export const inOneText = (files: Tree): string =>
  Object.entries(files)
    .toSorted(([left], [right]) => (left < right ? -1 : 1))
    .map(([path, text]) => `==> ${path} <==\n${text}`)
    .join('');

function filesInOneText(joined: string): Tree {
  const [, ...parts] = joined.split(/^==> (.+) <==\n/m);
  return Object.fromEntries(parts.flatMap((path, index) => (index % 2 === 0 ? [[path, parts[index + 1]]] : [])));
}

const approved: Tree = {
  ...treeOf(join(SUITE, APPROVED_FOLDER, 'target')),
  ...filesInOneText(readFileSync(join(SUITE, APPROVED_FOLDER, 'evals.txt'), 'utf8')),
};

export const isGenerated = (path: string): boolean => Object.hasOwn(approved, path);

export function shownText(path: string, text: string): string {
  if (approved[path] === text) return LABEL;
  const difference = lineDifference(approved[path], text);
  if (difference.shared < LEAST_SHARED_PART) return text;
  return `${LABEL}except for these lines (- left out, + added, each after the line before it):\n${difference.text}`;
}
