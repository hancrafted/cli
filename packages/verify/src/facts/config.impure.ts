import type { FsRead } from '@hancrafted/kernel';

import { InvalidCall } from '../lib/invalid-call.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { detectBaseBranch, mustGit, runGitUntrimmed } from './git-facts.impure.ts';
import type { ConfigCall, ReadAt } from './project-settings.types.ts';

export async function readConfig({ ports, cwd, readSettings }: ConfigCall, readAt?: ReadAt): Promise<VerifyConfig> {
  const answer = await readSettings(readAt);
  if (answer.kind === 'refused') throw new InvalidCall(answer.lines.join('\n'));
  const { verify, baseBranch, documentFiles } = answer.value;
  return { ...verify, baseBranch: baseBranch ?? (await detectBaseBranch(ports, cwd)), documentFiles };
}

async function readIn({ ports, cwd }: ConfigCall, treeish: string, path: string): Promise<FsRead> {
  const shown = await runGitUntrimmed(ports, cwd, ['show', `${treeish}:./${path}`]);
  if (shown.status === 0) return { kind: 'text', text: shown.stdout };
  const listed = await mustGit(ports, cwd, ['ls-tree', '--name-only', treeish, '--', path]);
  if (listed.stdout === '') return { kind: 'missing' };
  throw new Error(`git cannot show ${path} of ${treeish}: ${shown.stderr}`);
}

export const configAt = (call: ConfigCall, treeish: string): Promise<VerifyConfig> =>
  readConfig(call, (path) => readIn(call, treeish, path));
