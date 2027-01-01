import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { git, runHancrafted, temporaryFolder } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';

const QUESTIONS = [
  'markdown query docs/a.md',
  'markdown assess docs/a.md',
  'markdown audit',
  'adr packs list',
  'slot',
  'version',
  '--help',
];

const DRY_RUNS = ['verify quick --dry-run', 'init --integrations=oxfmt --dry-run'];

function runAll(project: string, commands: readonly string[][], exit = 0): void {
  for (const args of commands) {
    const { status, stderr } = runHancrafted(args, { cwd: project });
    if (status !== exit) throw new Error(`hancrafted ${args.join(' ')} exited ${status}: ${stderr}`);
  }
}

const wordsOf = (commands: readonly string[]): string[][] => commands.map((command) => command.split(' '));

const setups: Readonly<Record<string, Setup>> = {
  'every question was asked': (project) =>
    runAll(project, [...wordsOf(QUESTIONS), ['init', 'render', join(temporaryFolder(), 'rendered')]]),
  'all is committed, then verify and init ran with --dry-run': (project) => {
    git(project, 'add', '.');
    git(project, 'commit', '--quiet', '--message', 'start');
    runAll(project, wordsOf(DRY_RUNS));
  },
  'hancrafted zebra and hancrafted without a command ran': (project) => {
    runAll(project, [['zebra']], 2);
    runAll(project, [[]]);
  },
};

export const runRecordSupport: Support = { setups, observe: observeRunRecords };
