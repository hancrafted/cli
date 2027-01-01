import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { proofSupport } from './proof-setups.ts';
import { support as shared } from './setups.ts';

const INSTALLED = 'node_modules/.bin/hancrafted';

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  'branch topic, and the project has hancrafted': (project) => {
    writeFiles(project, { [INSTALLED]: `#!/bin/sh\nexec ${proofSupport.words?.(project).hancrafted} "$@"\n` });
    chmodSync(join(project, INSTALLED), 0o755);
    return shared.setups?.['branch topic']?.(project);
  },
};

export const runRecordSupport: Support = {
  setups,
  observe: (project) => ({ ...shared.observe?.(project), ...observeRunRecords(project) }),
  words: proofSupport.words,
};
