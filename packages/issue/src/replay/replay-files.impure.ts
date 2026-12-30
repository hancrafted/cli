import { join } from 'node:path';
import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceMessage } from '../evidence/evidence-message.pure.ts';
import { loadHandWritten } from '../score/files.impure.ts';
import type { Hashes } from '../score/score.types.ts';
import { fieldsText } from '../triage/message.pure.ts';
import { evidenceSkillText, skillText } from '../triage/run-triage.impure.ts';
import { parseReplaySet } from './replay-set.pure.ts';
import type { LoadedReplaySet } from './replay-set.types.ts';

export const CHECKS_FOLDER = 'evals/issue/checks';

const NO_TICKET = { title: '', body: '', comments: [] };

const inFolder = (folder: AbsolutePath, name: string): AbsolutePath => join(folder, name) as AbsolutePath;

export const hasReplaySet = (fs: Fs, folder: AbsolutePath): boolean =>
  fs.kindOf(inFolder(folder, 'set.json'), true) !== undefined;

export function loadReplaySet(fs: Fs, folder: AbsolutePath): LoadedReplaySet {
  const set = loadHandWritten(fs, inFolder(folder, 'set.json'), 'set.json');
  const solved = loadHandWritten(fs, inFolder(folder, 'already-solved.json'), 'already-solved.json');
  const parsed = parseReplaySet({ set: set.document, solved: solved.document });
  if (parsed.kind === 'refused') throw new Error(parsed.problems.join('\n'));
  return { set: parsed.set, solved: parsed.solved, text: set.text };
}

export function replayHashes(
  { hash, assets }: Pick<Ports, 'hash' | 'assets'>,
  { fields, decisions = [] }: TriageConfig,
  setText: string,
): Hashes {
  const skill = skillText(assets);
  const evidenceSkill = evidenceSkillText(assets);
  const message = evidenceMessage({ skill, evidenceSkill, fields, decisions, ticket: NO_TICKET });
  return {
    set: hash.sha256(setText),
    config: hash.sha256(fieldsText(fields)),
    skill: hash.sha256(`${skill}${evidenceSkill}`),
    message: hash.sha256(message),
  };
}
