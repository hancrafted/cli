import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';

const USAGE_FILE = 'packages/markdown/acceptance/support/usage.txt';
const DOCUMENT_FOLDERS = ['docs', 'docs/sub'];
const INDEXES = ['docs/index.md', 'docs/sub/index.md'];

const setups: Readonly<Record<string, Setup>> = {
  'the indexes and their folders are read-only': (project) => {
    const folders = DOCUMENT_FOLDERS.map((folder) => join(project, folder));
    for (const index of INDEXES) chmodSync(join(project, index), 0o444);
    for (const folder of folders) chmodSync(folder, 0o555);
    onTestFinished(() => folders.forEach((folder) => chmodSync(folder, 0o755)));
  },
};

const words = () => ({ usage: readFileSync(USAGE_FILE, 'utf8').trimEnd() });

export const support: Support = { setups, words };
