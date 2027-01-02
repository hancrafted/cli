import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { CONFIG_FILE } from '../../../../tooling/acceptance/hancrafted.ts';
import { support } from './setups.ts';
import { commitAll, runAndCommit, SET_UP, setUpProject } from './steps.ts';

type Edit = readonly [before: string, after: string];

function changed(text: string, [before, after]: Edit): string {
  if (!text.includes(before)) throw new Error(`the setup finds no "${before}" in ${CONFIG_FILE}`);
  return text.replace(before, after);
}

const setUpWithConfigEdits =
  (...edits: readonly Edit[]): Setup =>
  (project) => {
    const variables = setUpProject(project);
    const file = join(project, CONFIG_FILE);
    writeFileSync(file, edits.reduce(changed, readFileSync(file, 'utf8')));
    commitAll(project);
    return variables;
  };

const ON_TOP = 'then the input on top (package.json and hancrafted.config.yaml merged)';

const COMMENTED_INTEGRATION: Edit = ['    - husky\n', '    # Agreed with the team.\n    - husky\n'];

const ADDED_MARKDOWN = [
  COMMENTED_INTEGRATION,
  ['    - github-ci\n', '    - github-ci\n    - markdown # new\n'],
] as const;

const setups: Readonly<Record<string, Setup>> = {
  ...support.setups,
  [`${SET_UP}, ${ON_TOP}, then a comment above husky in hancrafted.config.yaml`]:
    setUpWithConfigEdits(COMMENTED_INTEGRATION),
  [`${SET_UP}, then in hancrafted.config.yaml a comment above husky and the integration markdown`]:
    setUpWithConfigEdits(...ADDED_MARKDOWN),
  [`${SET_UP}, then in hancrafted.config.yaml a comment above husky and the integration markdown, then hancrafted update`]:
    (project) => {
      const variables = setUpWithConfigEdits(...ADDED_MARKDOWN)(project) ?? {};
      runAndCommit(project, variables, 'update');
      return variables;
    },
  [`${SET_UP}, then the ignored paths of evals in .gitignore, and in hancrafted.config.yaml the integration evals, a comment above husky and another plan for pre-push`]:
    (project) => {
      const variables = setUpWithConfigEdits(
        COMMENTED_INTEGRATION,
        ['    - github-ci\n', '    - github-ci\n    - evals\n'],
        ['pre-push: push', 'pre-push: all # the team wants every check'],
      )(project);
      const ignored = join(project, '.gitignore');
      writeFileSync(ignored, `${readFileSync(ignored, 'utf8')}evals/.promptfoo/\nevals/skills/*/results/\n`);
      commitAll(project);
      return variables;
    },
};

export const ownConfigSupport: Support = { ...support, setups };
