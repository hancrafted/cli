import { under } from '../command/propose.impure.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import type { ChecksBasis, ChecksRequest } from './checks-command.types.ts';
import { CHECKS_FOLDER, loadReplaySet, replayHashes } from './replay-files.impure.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

export function checksBasis(request: ChecksRequest): ChecksBasis {
  const { ports, args, cwd } = request;
  const read = loadConfig(ports, under(cwd, args.config ?? CONFIG_FILE));
  if (read.kind === 'refused') throw new Error(read.problems.join('\n'));
  const { config } = read;
  const { text, ...loaded } = loadReplaySet(ports.fs, under(cwd, args.set ?? CHECKS_FOLDER));
  return { config, hashes: replayHashes(ports, config, text), ...loaded };
}
