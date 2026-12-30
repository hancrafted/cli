import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { under } from '../command/propose.impure.ts';
import { loadConfig } from '../config/load-config.impure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceMessage } from '../evidence/evidence-message.pure.ts';
import { loadHandWritten } from '../score/files.impure.ts';
import { fieldsText } from '../triage/message.pure.ts';
import { evidenceSkillText, skillText } from '../triage/run-triage.impure.ts';
import type { ChecksBasis, ChecksRequest } from './checks-command.types.ts';
import { parseReplaySet } from './replay-set.pure.ts';

const CONFIG_FILE = 'issue-triage.config.yaml';

const SET_FOLDER = 'evals/issue/checks';

const NO_TICKET = { title: '', body: '', comments: [] };

function setOf({ ports, cwd, args }: ChecksRequest) {
  const folder = under(cwd, args.set ?? SET_FOLDER);
  const file = (name: string) => join(folder, name) as AbsolutePath;
  const set = loadHandWritten(ports.fs, file('set.json'), 'set.json');
  const solved = loadHandWritten(ports.fs, file('already-solved.json'), 'already-solved.json');
  const parsed = parseReplaySet({ set: set.document, solved: solved.document });
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  return { set: parsed.set, solved: parsed.solved, text: set.text };
}

function hashesOf({ ports }: ChecksRequest, { fields, decisions = [] }: TriageConfig, set: string) {
  const { hash, assets } = ports;
  const skill = skillText(assets);
  const evidenceSkill = evidenceSkillText(assets);
  const message = evidenceMessage({ skill, evidenceSkill, fields, decisions, ticket: NO_TICKET });
  return {
    set: hash.sha256(set),
    config: hash.sha256(fieldsText(fields)),
    skill: hash.sha256(`${skill}${evidenceSkill}`),
    message: hash.sha256(message),
  };
}

export function checksBasis(request: ChecksRequest): ChecksBasis {
  const { ports, args, cwd } = request;
  const read = loadConfig(ports.fs, under(cwd, args.config ?? CONFIG_FILE));
  if (read.kind === 'refused') throw new Error(read.problems.join('\n'));
  const { config } = read;
  const { text, ...loaded } = setOf(request);
  return { config, hashes: hashesOf(request, config, text), ...loaded };
}
