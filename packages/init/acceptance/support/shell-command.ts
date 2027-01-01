import type { Support } from '../../../../tooling/acceptance/cases.ts';
import { commandLine } from '../../../../tooling/acceptance/hancrafted.ts';
import { support as shared } from './setups.ts';

const quoted = (part: string): string => `'${part.replaceAll("'", `'\\''`)}'`;

const words = (project: string) => ({
  ...shared.words?.(project),
  hancrafted: commandLine().flat().map(quoted).join(' '),
});

export const shellCommandSupport: Support = { ...shared, words };
