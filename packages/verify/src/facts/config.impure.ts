import type { FsRead } from '@hancrafted/kernel';

import { InvalidCall } from '../lib/invalid-call.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { detectBaseBranch, runGitUntrimmed } from './git-facts.impure.ts';
import type { ConfigCall, ReadAt } from './project-settings.types.ts';

export async function readConfig({ ports, cwd, readSettings }: ConfigCall, readAt?: ReadAt): Promise<VerifyConfig> {
  const answer = await readSettings(readAt);
  if (answer.kind === 'refused') throw new InvalidCall(answer.lines.join('\n'));
  const { verify, baseBranch, documentFiles } = answer.value;
  return { ...verify, baseBranch: baseBranch ?? (await detectBaseBranch(ports, cwd)), documentFiles };
}

export function configAt(call: ConfigCall, treeish: string): Promise<VerifyConfig> {
  return readConfig(call, async (path): Promise<FsRead> => {
    const shown = await runGitUntrimmed(call.ports, call.cwd, ['show', `${treeish}:./${path}`]);
    return shown.status === 0 ? { kind: 'text', text: shown.stdout } : { kind: 'missing' };
  });
}
