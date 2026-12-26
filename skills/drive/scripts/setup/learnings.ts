import { existsSync, readdirSync, readFileSync, rmdirSync } from 'node:fs';
import path from 'node:path';

import { parseDocument } from 'yaml';

import { DRIVE_FOLDER, run } from '../core/index.ts';
import { LEARNINGS_INSTALL, readRecordedVersion, renderHomeReadme, SELF } from './readme.pure.ts';

export const OLD_HOME = 'docs/drive';
export const OLD_STORE = `${OLD_HOME}/learnings`;
export const NEW_STORE = 'docs/agents/skill-home/learnings/drive';
const LEARNINGS_HOMES = ['skills', '.agents/skills', '.claude/skills'];
const OWN_SKILL_FILE = path.resolve(import.meta.dirname, '..', '..', 'SKILL.md');

export function ownVersion(skillFile = OWN_SKILL_FILE): string {
  const front = /^---\n([\s\S]*?)\n---/.exec(readFileSync(skillFile, 'utf8'))?.[1] ?? '';
  const version = (parseDocument(front).toJS() as { metadata?: { version?: unknown } } | null)?.metadata?.version;
  if (typeof version !== 'string') throw new Error(`${skillFile} has no metadata.version`);
  return version;
}

export const learningsInstalled = (root: string): boolean =>
  LEARNINGS_HOMES.some((home) => existsSync(path.join(root, home, 'learnings', 'SKILL.md')));

export const oldStoreExists = (root: string): boolean => existsSync(path.join(root, OLD_STORE));

export function moveOldStore(root: string): void {
  if (existsSync(path.join(root, NEW_STORE)))
    throw new Error(`${NEW_STORE} already exists; merge it with ${OLD_STORE} by hand, then rerun setup`);
  const mkdir = run('mkdir', ['-p', path.dirname(path.join(root, NEW_STORE))]);
  if (mkdir.status !== 0) throw new Error(mkdir.stderr);
  const moved = run('git', ['mv', OLD_STORE, NEW_STORE], { cwd: root });
  if (moved.status !== 0) throw new Error(`git mv ${OLD_STORE} ${NEW_STORE} failed:\n${moved.stderr}`);
}

export const oldHomeExists = (root: string): boolean => existsSync(path.join(root, OLD_HOME));

function gitMove(root: string, from: string, to: string): void {
  const moved = run('git', ['mv', from, to], { cwd: root });
  if (moved.status !== 0) throw new Error(`git mv ${from} ${to} failed:\n${moved.stderr}`);
}

export function moveOldHome(root: string): string[] {
  if (existsSync(path.join(root, DRIVE_FOLDER)))
    throw new Error(`${DRIVE_FOLDER} already exists; merge it with ${OLD_HOME} by hand, then rerun setup`);
  const notes: string[] = [];
  if (oldStoreExists(root)) {
    moveOldStore(root);
    notes.push(`✔ moved ${OLD_STORE} to ${NEW_STORE} with git mv`);
  }
  if (readdirSync(path.join(root, OLD_HOME)).length === 0) {
    rmdirSync(path.join(root, OLD_HOME));
    return notes;
  }
  const mkdir = run('mkdir', ['-p', path.dirname(path.join(root, DRIVE_FOLDER))]);
  if (mkdir.status !== 0) throw new Error(mkdir.stderr);
  gitMove(root, OLD_HOME, DRIVE_FOLDER);
  notes.push(`✔ moved ${OLD_HOME} to ${DRIVE_FOLDER} with git mv`);
  if (existsSync(path.join(root, DRIVE_FOLDER, 'README.md')) && !existsSync(path.join(root, AGENTS_MD))) {
    gitMove(root, `${DRIVE_FOLDER}/README.md`, AGENTS_MD);
    notes.push(`✔ renamed ${DRIVE_FOLDER}/README.md to AGENTS.md`);
  }
  return notes;
}

export function installLearnings(root: string): void {
  const [command = '', ...args] = LEARNINGS_INSTALL.split(' ');
  const result = run(command, args, { cwd: root });
  if (result.status !== 0) throw new Error(`${LEARNINGS_INSTALL} failed:\n${result.stderr}`);
}

const AGENTS_MD = `${DRIVE_FOLDER}/AGENTS.md`;

export interface LearningsApproval {
  approve: boolean;
  install: (root: string) => void;
}

type Write = (relative: string, text: string) => void;

export function pendingNote(root: string): string {
  const steps = [
    ...(learningsInstalled(root) ? [] : [`install learnings (${LEARNINGS_INSTALL})`]),
    ...(oldStoreExists(root) ? [`git mv ${OLD_STORE} ${NEW_STORE}`] : []),
    ...(oldHomeExists(root) ? [`git mv ${OLD_HOME} ${DRIVE_FOLDER}`, `rename README.md to AGENTS.md`] : []),
    `record ${SELF}@${ownVersion()} in ${AGENTS_MD}`,
  ];
  return `! pending, one step: ${steps.join('; ')}. Rerun \`drive setup --approve-learnings\` to approve it.`;
}

function recordVersion(root: string, write: Write): void {
  const version = ownVersion();
  const file = path.join(root, AGENTS_MD);
  const existing = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (readRecordedVersion(existing) === `${SELF}@${version}`) return;
  write(AGENTS_MD, renderHomeReadme(existing, version, new Date().toISOString().slice(0, 10)));
}

function approvedStep(root: string, install: (root: string) => void): string[] {
  const notes: string[] = [];
  if (oldStoreExists(root)) {
    moveOldStore(root);
    notes.push(`✔ moved ${OLD_STORE} to ${NEW_STORE} with git mv`);
  }
  if (!learningsInstalled(root)) {
    install(root);
    if (!learningsInstalled(root)) throw new Error(`${LEARNINGS_INSTALL} ran, but learnings is still not installed`);
    notes.push('✔ installed learnings');
  }
  return notes;
}

export function learningsStep(root: string, { approve, install }: LearningsApproval, write: Write): string[] {
  const pending = oldStoreExists(root) || !learningsInstalled(root);
  if (pending && !approve) return [pendingNote(root)];
  const notes = approvedStep(root, install);
  recordVersion(root, write);
  return notes;
}
