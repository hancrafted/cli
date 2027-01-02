import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY, type Variables } from '../../../../tooling/acceptance/hancrafted.ts';
import { type Tree, treeOf } from '../../../../tooling/acceptance/layers.ts';
import { withConfigSummary } from './config-summary.ts';
import { support as shared } from './setups.ts';
import { standIns } from './stand-ins.ts';
import { editConfig, editJson, runAndCommit, SET_UP, setupNamed, setUpProject } from './steps.ts';

const MANIFEST = '.hancrafted/manifest.json';
const CI = '.github/workflows/ci.yml';
const WRAPPER = join(REPOSITORY, 'packages/init/acceptance/support/beside-another-program.sh');
const HUSKY_IN_APP = 'husky set up in the folder app, and git does not run its hooks';

interface Before {
  readonly files: Tree;
  readonly recorded: ReadonlySet<string>;
}

const projectsBefore = new Map<string, Before>();

function recordedParts(project: string): [string, string][] {
  const file = join(project, MANIFEST);
  if (!existsSync(file)) return [];
  const { parts } = JSON.parse(readFileSync(file, 'utf8')) as { parts: Record<string, { policy: string }> };
  return Object.entries(parts).map(([key, { policy }]) => [key, policy]);
}

function stateOf(project: string): Before {
  return { files: treeOf(project), recorded: new Set(recordedParts(project).map(([key]) => key)) };
}

function ownFilesRecordedAsWritten(project: string): string {
  const now = treeOf(project);
  const before = projectsBefore.get(project) ?? stateOf(project);
  projectsBefore.set(project, before);
  const isUntouched = (path: string): boolean => before.files[path] !== undefined && before.files[path] === now[path];
  const claimed = recordedParts(project)
    .filter(([key, policy]) => key.startsWith('file:') && policy !== 'kept' && !before.recorded.has(key))
    .map(([key]) => key.slice('file:'.length))
    .filter(isUntouched);
  return claimed.map((path) => `${path}\n`).join('') || 'none\n';
}

function keptParts(project: string): string {
  const kept = recordedParts(project).flatMap(([key, policy]) => (policy === 'kept' ? [`${key}\n`] : []));
  return kept.join('') || 'none\n';
}

function besideAnotherProgram(project: string): Variables {
  const variables = setupNamed('committed')(project) ?? {};
  const [bin] = variables.PATH.split(':');
  mkdirSync(join(bin, 'stand-in'));
  renameSync(join(bin, 'npm'), join(bin, 'stand-in/npm'));
  symlinkSync(WRAPPER, join(bin, 'npm'));
  return variables;
}

function keepingCi(project: string): Variables {
  const variables = setUpProject(project);
  runAndCommit(project, variables, 'update', `--keep=${CI}`);
  return standIns(project);
}

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  'committed, and another program writes the file ANOTHER_PROGRAM_WRITES while npm runs': besideAnotherProgram,
  [`${SET_UP}, then ci.yml kept with --keep and still equal to the shipped text`]: keepingCi,
  [`${SET_UP}, then ci.yml kept, taken back with --force=${CI}, and baseBranch changed to develop`]: (project) => {
    runAndCommit(project, keepingCi(project), 'update', `--force=${CI}`);
    editConfig(project, { project: { baseBranch: 'develop' } });
    return standIns(project);
  },
  [`${HUSKY_IN_APP}, then the script prepare changed to "cd .. && node setup.js" and kept`]: (project) => {
    setupNamed(HUSKY_IN_APP)(project);
    editJson(project, 'app/package.json', (file) => ({
      ...file,
      scripts: { ...(file.scripts as object), prepare: 'cd .. && node setup.js' },
    }));
    runAndCommit(join(project, 'app'), { ...standIns(project), HUSKY: '0' }, 'update', '--keep=package.json');
    return standIns(project);
  },
};

export const ownershipSupport: Support = withConfigSummary({
  setups,
  observe: (project) => ({
    ...shared.observe?.(project),
    'observed/own-files-recorded-as-written.txt': ownFilesRecordedAsWritten(project),
    'observed/parts-recorded-as-kept.txt': keptParts(project),
  }),
});
