import { markdownSection } from '../integrations/markdown.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { choicesIn } from './config-choices.pure.ts';

const DOCUMENT_FILES = ['*.md', 'docs/**/*.md'];

const PLAIN = /^[A-Za-z][\w./-]*$/;
const OTHER_TYPE = /^(?:true|false|null|yes|no|on|off|y|n)$/i;

const textIn = (text: string): string =>
  PLAIN.test(text) && !OTHER_TYPE.test(text) ? text : `'${text.replaceAll("'", "''")}'`;

const listIn = (items: readonly string[], indent: string): string =>
  items.length === 0 ? ' []' : items.map((item) => `\n${indent}- ${textIn(item)}`).join('');

const documentFilesOf = (input: Pick<PlanInput, 'answers'>): string[] => [
  ...DOCUMENT_FILES,
  ...(has(input, 'skills') ? ['.agents/skills/**/*.md'] : []),
  ...(has(input, 'evals') ? ['skills/**/*.md'] : []),
];

function gitHooksIn(input: Pick<PlanInput, 'answers'>): string {
  const plans = Object.entries(choicesIn(input.answers).at(-1)?.value ?? {});
  return plans.length === 0 ? ' {}' : plans.map(([hook, plan]) => `\n    ${hook}: ${plan}`).join('');
}

export function configTemplate(input: Pick<PlanInput, 'answers' | 'facts' | 'version'>): string {
  const { facts, answers, version } = input;
  return `# The config of hancrafted for this project. hancrafted init wrote it once; from now on it is yours.
# hancrafted update sets hancraftedVersion, and it adds a choice below init or verify.gitHooks that is missing.
hancraftedVersion: '${version}'
project:
  # The branch that pull requests merge into.
  baseBranch: ${textIn(facts.defaultBranch)}
  # A change that touches only these files runs no check of the code.
  documentFiles:${listIn(documentFilesOf(input), '    ')}
init:
  integrations:${listIn(answers.integrations, '    ')}
  lintRules:${listIn(answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES, '    ')}
adr:
  packs:${listIn(answers.archgate?.packs ?? [], '    ')}
verify:
  # The plan that each git hook runs. false switches a hook off.
  gitHooks:${gitHooksIn(input)}
${markdownSection(input)}`;
}
