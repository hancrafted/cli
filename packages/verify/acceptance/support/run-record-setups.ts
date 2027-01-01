import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { proofSupport } from './proof-setups.ts';
import { support as shared } from './setups.ts';

const RUN_RECORDS = '.hancrafted/runs';
const INSTALLED = 'node_modules/.bin/hancrafted';

const branchTopic: Setup = (project) => {
  onTestFinished(() => {
    if (existsSync(join(project, RUN_RECORDS))) chmodSync(join(project, RUN_RECORDS), 0o755);
  });
  return shared.setups?.['branch topic']?.(project);
};

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  'branch topic': branchTopic,
  'branch topic, and the project has hancrafted': (project) => {
    writeFiles(project, { [INSTALLED]: `#!/bin/sh\nexec ${proofSupport.words?.(project).hancrafted} "$@"\n` });
    chmodSync(join(project, INSTALLED), 0o755);
    return branchTopic(project);
  },
};

export const runRecordSupport: Support = {
  setups,
  observe: (project) => ({ ...shared.observe?.(project), ...observeRunRecords(project) }),
  words: proofSupport.words,
};
