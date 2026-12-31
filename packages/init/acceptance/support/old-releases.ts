import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { support as shared } from './setups.ts';
import { standIns } from './stand-ins.ts';
import { commitAll, editConfig, editJson, runAndCommit, SET_UP, setUpProject } from './steps.ts';

const LEARNINGS_CHECK =
  'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
  '--config .agents/skills/learnings/markdown-harness.config.yaml && node .agents/skills/learnings/scripts/learnings.ts check';

const setUpWith =
  (integrations: string, change: (project: string) => void): Setup =>
  (project) => {
    commitAll(project);
    runAndCommit(project, standIns(project), 'init', `--integrations=${integrations}`);
    change(project);
    return standIns(project);
  };

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  [`${SET_UP}, then the manifest deleted`]: (project) => {
    const variables = setUpProject(project);
    rmSync(join(project, '.hancrafted'), { recursive: true });
    commitAll(project);
    return variables;
  },
  'github-ci and nightly set up, then nightly taken out of harness.config.json': setUpWith(
    'github-ci,nightly',
    (project) => editConfig(project, { integrations: ['github-ci'] }),
  ),
  'markdown-harness set up, then the check of the learnings added to the script check:docs': setUpWith(
    'markdown-harness',
    (project) =>
      editJson(project, 'package.json', (file) => ({
        ...file,
        scripts: { 'check:docs': `hancrafted markdown check && ${LEARNINGS_CHECK}` },
      })),
  ),
};

export const oldReleaseSupport: Support = { ...shared, setups };
