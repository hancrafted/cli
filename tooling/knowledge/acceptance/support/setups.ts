import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { REPOSITORY } from '../../../acceptance/hancrafted.ts';
import { addTools, editText, withTools } from '../../../acceptance/repository.ts';

const withEdit = (path: string, edit: (text: string) => string) =>
  withTools((project) => editText(project, path, edit));

const setups = {
  'the tools of this repository': addTools,
  'the tools and the command hancrafted': withTools((project) => {
    mkdirSync(join(project, 'packages'), { recursive: true });
    symlinkSync(join(REPOSITORY, 'packages/cli'), join(project, 'packages/cli'));
  }),
  'a glossary has no type': withEdit('packages/slots/GLOSSARY.md', (text) => text.replace(/^type:.*\n/m, '')),
  'a vision has no signature': withEdit('docs/vision/product.md', (text) =>
    text.replace(/^verified:\n(?: .*\n)+/m, ''),
  ),
  'an ADR has a status that does not exist': withEdit(
    '.archgate/adrs/ARCH-001-one-binary-one-command-contract.md',
    (text) => text.replace('---\n', '---\nstatus: zebra\n'),
  ),
  'the readme has a dead link': withEdit('README.md', (text) => `${text}\n[a](gone-zebra.md)\n`),
  'the guide does not list the product vision': withEdit('AGENTS.md', (text) =>
    text.replace(/^- \[.*\]\(docs\/vision\/product\.md\).*\n/m, ''),
  ),
};

export const support = { setups };
