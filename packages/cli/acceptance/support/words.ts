import { readFileSync } from 'node:fs';
import type { Support } from '../../../../tooling/acceptance/cases.ts';

const HELP_FILE = 'packages/cli/acceptance/cases/success/help/stdout.txt';

export const support: Support = {
  words: () => ({ help: readFileSync(HELP_FILE, 'utf8').trimEnd() }),
};
