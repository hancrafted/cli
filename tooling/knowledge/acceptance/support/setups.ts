import { existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { REPOSITORY } from '../../../acceptance/hancrafted.ts';
import type { Tree } from '../../../acceptance/layers.ts';
import { addTools, editText, readText, withTools } from '../../../acceptance/repository.ts';

const withEdit = (path: string, edit: (text: string) => string) =>
  withTools((project) => editText(project, path, edit));

const VISIONS = ['product', 'software-architecture', 'information-architecture'].map(
  (name) => `docs/vision/${name}.md`,
);
const withoutSignature = (text: string): string => text.replace(/^verified:\n(?: .*\n)+/m, '');

const ANSWERS = '.git/answers';

interface Check {
  readonly root: string;
  readonly config: string;
  readonly result: { readonly summary: { readonly governedFiles: number; readonly invalidFiles: number } };
}

const checksIn = (answer: Check | { runs: { response: Check }[] }): Check[] =>
  'runs' in answer ? answer.runs.map(({ response }) => response) : [answer];

function lineOf({ root, config, result: { summary } }: Check): string {
  return `${root}: ${summary.governedFiles} checked, ${summary.invalidFiles} refused by ${config}`;
}

function observe(project: string): Tree {
  if (!existsSync(join(project, ANSWERS))) return {};
  const answers = readText(project, ANSWERS)
    .split(/(?<=^\})\n/m)
    .filter(Boolean);
  const checks = answers.flatMap((answer) => checksIn(JSON.parse(answer) as Check));
  return { 'checked.txt': checks.map((check) => `${lineOf(check)}\n`).join('') };
}

const setups = {
  'the tools of this repository': addTools,
  'the tools and the command hancrafted': withTools((project) => {
    mkdirSync(join(project, 'packages'), { recursive: true });
    symlinkSync(join(REPOSITORY, 'packages/cli'), join(project, 'packages/cli'));
  }),
  'a glossary has no type': withEdit('packages/slots/GLOSSARY.md', (text) => text.replace(/^type:.*\n/m, '')),
  'a vision has no signature': withEdit('docs/vision/product.md', withoutSignature),
  'the guide has no signature': withEdit('AGENTS.md', withoutSignature),
  'no vision says its direction': withTools((project) => {
    for (const path of VISIONS) editText(project, path, (text) => text.replace('## Direction\n', ''));
  }),
  'an ADR has a status that does not exist': withEdit(
    '.archgate/adrs/ARCH-001-one-binary-one-command-contract.md',
    (text) => text.replace('---\n', '---\nstatus: zebra\n'),
  ),
  'the readme has a dead link': withEdit('README.md', (text) => `${text}\n[a](gone-zebra.md)\n`),
  'the guide does not list the product vision': withEdit('AGENTS.md', (text) =>
    text.replace(/^- \[.*\]\(docs\/vision\/product\.md\).*\n/m, ''),
  ),
};

export const support = { setups, observe };
