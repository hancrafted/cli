import { readFileSync } from 'node:fs';
import type { Support } from '../../../../tooling/acceptance/cases.ts';
import { commandLine } from '../../../../tooling/acceptance/hancrafted.ts';
import { support as shared } from './setups.ts';

const HELP_FILE = 'packages/markdown/acceptance/cases/command-line/success/help/stdout.txt';

const quoted = (part: string): string => `'${part.replaceAll("'", `'\\''`)}'`;

const words = (project: string) => ({
  ...shared.words?.(project),
  help: readFileSync(HELP_FILE, 'utf8').trimEnd(),
  hancrafted: commandLine().flat().map(quoted).join(' '),
});

export const shellCommandSupport: Support = { ...shared, words };
