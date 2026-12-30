import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';

const DOCUMENT_FOLDERS = ['docs', 'docs/sub'];

const setups: Readonly<Record<string, Setup>> = {
  'the document folders are read-only': (project) => {
    const folders = DOCUMENT_FOLDERS.map((folder) => join(project, folder));
    for (const folder of folders) chmodSync(folder, 0o555);
    onTestFinished(() => folders.forEach((folder) => chmodSync(folder, 0o755)));
  },
};

export const support = { setups };
