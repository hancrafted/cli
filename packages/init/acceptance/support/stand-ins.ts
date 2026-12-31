import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { REPOSITORY, temporaryFolder, type Variables } from '../../../../tooling/acceptance/hancrafted.ts';

const SUPPORT = join(REPOSITORY, 'packages/init/acceptance/support');
const STAND_INS = ['npm', 'npx', 'gh', 'hancrafted'];
const REAL_TOOLS = ['git', 'sh', 'basename', 'date', 'dirname', 'mkdir', 'rm', 'sleep'];

const logs = new Map<string, string>();

function located(tool: string): string {
  const candidates = (process.env.PATH ?? '').split(delimiter).map((folder) => join(folder, tool));
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) throw new Error(`the tests need ${tool} on PATH`);
  return found;
}

export function standIns(project: string): Variables {
  const bin = temporaryFolder();
  for (const tool of STAND_INS) symlinkSync(join(SUPPORT, 'stand-in.sh'), join(bin, tool));
  for (const tool of REAL_TOOLS) symlinkSync(located(tool), join(bin, tool));
  symlinkSync(process.execPath, join(bin, 'node'));
  const log = join(bin, 'calls.log');
  writeFileSync(log, '');
  logs.set(project, log);
  return { PATH: bin, STAND_IN_LOG: log, STAND_IN_NPM_INSTALL: join(SUPPORT, 'npm-install.ts') };
}

export function toolCalls(project: string): string {
  const log = logs.get(project);
  if (log === undefined) throw new Error('the case names no setup, so real tools could start');
  return readFileSync(log, 'utf8');
}
