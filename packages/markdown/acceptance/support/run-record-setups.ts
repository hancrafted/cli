import { renameSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { temporaryFolder, writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';

const foldersOutside = new Map<string, string>();

const setups: Readonly<Record<string, Setup>> = {
  'rules.yaml is in a folder outside the repository': (project) => {
    const outside = temporaryFolder();
    renameSync(join(project, 'rules.yaml'), join(outside, 'rules.yaml'));
    writeFiles(project, { 'words-to-look-for.txt': `${outside}\n` });
    foldersOutside.set(project, outside);
  },
};

export const runRecordSupport: Support = {
  setups,
  observe: observeRunRecords,
  words: (project) => ({ outside: foldersOutside.get(project) ?? 'no folder outside' }),
};
