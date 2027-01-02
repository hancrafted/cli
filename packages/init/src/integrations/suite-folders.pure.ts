import type { Answers } from '../plan/plan.types.ts';
import { yamlQuote } from './github-ci-steps.pure.ts';

export const EXAMPLE_SUITES = 'evals/skills/';

const EXPRESSION = '${{';
const LITERAL_EXPRESSION = "${{ '${{' }}";

const IS_PLAIN = /^[A-Za-z0-9._][\w./-]*$/;

const foldersIn = ({ suiteFolders }: Answers): readonly string[] => suiteFolders ?? [EXAMPLE_SUITES];

const inWorkflow = (folder: string): string => folder.replaceAll(EXPRESSION, LITERAL_EXPRESSION);

const named = (answers: Answers): string =>
  foldersIn(answers)
    .map((folder) => folder.replace(/\/$/, ''))
    .join(' or ');

const scriptText = (text: string): string => text.replaceAll('\\', '\\\\').replaceAll("'", "\\'");

const scriptString = (folder: string): string => `'${inWorkflow(scriptText(folder))}'`;

export function suiteDescription(answers: Answers): string {
  const text = `The skill to evaluate, the folder name under ${inWorkflow(named(answers))}`;
  return foldersIn(answers).every((folder) => IS_PLAIN.test(folder)) ? text : yamlQuote(text);
}

export function suiteLookup(answers: Answers): string {
  const [first = '', ...others] = foldersIn(answers).map(scriptString);
  const suite = "env.SKILL + '/promptfooconfig.yaml'";
  const found =
    others.length === 0
      ? `fs.existsSync(${first} + ${suite})`
      : `[${[first, ...others].join(', ')}].some((folder) => fs.existsSync(folder + ${suite}))`;
  return `if (!${found}) refuse('the skill input names no folder under ${inWorkflow(scriptText(named(answers)))}');`;
}

export function reportPaths(answers: Answers): string[] {
  const folders = foldersIn(answers);
  const paths = folders.map((folder) => `${inWorkflow(folder)}\${{ inputs.skill }}/results/*/report.md`);
  const isPlain = paths.length === 1 && IS_PLAIN.test(folders[0] ?? '');
  return isPlain ? [`path: ${paths[0]}`] : ['path: |', ...paths.map((path) => `  ${path}`)];
}

const ignored = (folder: string): string => folder.replace(/[\\*?[]/g, '\\$&').replace(/^[#!]/, '\\$&');

export const ignoredResults = (answers: Answers): string[] =>
  foldersIn(answers).map((folder) => `${ignored(folder)}*/results/`);
