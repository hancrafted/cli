import path from 'node:path';

import { parse, stringify } from 'yaml';

export const OLD_HOME_PATH = 'docs/claude-project-context';
export const HOME_PATH = 'docs/agents/skill-home/claude-project-context';
export const CONFIG_PATH = `${HOME_PATH}/config.yml`;
export const CONTRACT_PATH = `${HOME_PATH}/AGENTS.md`;
export const GITIGNORE_LINE = `${HOME_PATH}/*/`;
const OLD_GITIGNORE_LINE = `${OLD_HOME_PATH}/*/`;

export const DEFAULT_CANDIDATES: string[] = [
  'docs/**/*.md',
  '**/GLOSSARY.md',
  'README.md',
  'AGENTS.md',
  'CLAUDE.md',
  'docs/**/*.yml',
  'docs/**/*.yaml',
  '*.yml',
  '*.yaml',
  'skills/*/*.yml',
  'skills/*/*.yaml',
];

export interface Config {
  files: string[];
  candidates: string[];
}

export interface Copy {
  name: string;
  source: string;
}

export interface FolderDiff {
  changed: string[];
  added: string[];
  removed: string[];
}

const CONFIG_KEYS = ['files', 'candidates'];
const SKILL_FILE_RE = /^skills\/([^/]+)\/(.+)$/;

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function readMapping(text: string): Record<string, unknown> {
  let root: unknown;
  try {
    root = parse(text) ?? {};
  } catch (error) {
    throw new Error(`${CONFIG_PATH} is not valid YAML: ${(error as Error).message}`, { cause: error });
  }
  if (typeof root !== 'object' || root === null || Array.isArray(root))
    throw new Error(`${CONFIG_PATH} must be a mapping`);
  return root as Record<string, unknown>;
}

function readList(record: Record<string, unknown>, key: string): string[] {
  const value = record[key] ?? [];
  if (!isTextList(value)) throw new Error(`${key} in ${CONFIG_PATH} must be a list of text entries`);
  return value;
}

export function parseConfig(text: string): Config {
  const record = readMapping(text);
  const unknown = Object.keys(record).find((key) => !CONFIG_KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`unknown key '${unknown}' in ${CONFIG_PATH}; expected files, candidates`);
  return { files: readList(record, 'files'), candidates: readList(record, 'candidates') };
}

export const renderConfig = (files: string[]): string => stringify({ files, candidates: DEFAULT_CANDIDATES });

const CONTRACT_BODY = `# Claude project context

The skill home of \`/claude-project-context\`: the project's list of documents uploaded to the Claude Desktop project, written by its setup. Read this file, not the skill, to use the home.

## Contents

- \`config.yml\`: committed settings. \`files\` lists the paths and globs to upload; \`candidates\` lists the globs a proposal may come from.
- \`main/\` and \`<branch-slug>/\`: git-ignored upload folders, each with a \`.synced\` stamp. Never commit them.

## Format

\`config.yml\` is YAML with the two keys \`files\` and \`candidates\`, each a list of paths or globs. No other key is allowed.

## Naming

- Upload names: a file under \`skills/<name>/\` uploads as \`<name>-<basename>\`; any other file keeps its basename.
- A branch folder is the branch name with \`/\` turned into \`-\` (\`feat/x\` becomes \`feat-x/\`).

## Freshness

\`config.yml\` is a settings file: it carries no \`stale_after\` and changes only when the user accepts a proposal or edits it. The upload folders are rebuilt on every sync, and the \`.synced\` stamp dates the last one.

\`generated.by\` is the version of the skill that last ran setup here; a newer skill migrates this home when it differs.
`;

export const renderContract = (version: string, today: string): string =>
  `---
type: agents
generated:
  by: claude-project-context@${version}
  at: ${today}
---

${CONTRACT_BODY}`;

export function contractWriter(text: string): string | null {
  return /^\s+by: claude-project-context@(\S+)/m.exec(text)?.[1] ?? null;
}

export function addGitignoreLine(existing: string): string {
  const lines = existing.split('\n');
  if (lines.some((line) => line.trim() === OLD_GITIGNORE_LINE)) {
    const moved = lines.map((line) => (line.trim() === OLD_GITIGNORE_LINE ? GITIGNORE_LINE : line));
    return moved
      .filter((line, at) => line.trim() !== GITIGNORE_LINE || moved.findIndex((l) => l.trim() === line.trim()) === at)
      .join('\n');
  }
  if (lines.some((line) => line.trim() === GITIGNORE_LINE)) return existing;
  const separator = existing === '' || existing.endsWith('\n') ? '' : '\n';
  return `${existing}${separator}${GITIGNORE_LINE}\n`;
}

export function expandEntries(entries: string[], atRef: string[]): string[] {
  const files = entries.flatMap((entry) => {
    const matches = atRef.filter((file) => path.matchesGlob(file, entry));
    if (matches.length === 0) throw new Error(`${entry} in ${CONFIG_PATH} matches no file`);
    return matches;
  });
  return [...new Set(files)];
}

function uploadName(file: string): string {
  const skill = SKILL_FILE_RE.exec(file);
  const base = path.basename(file);
  return skill === null ? base : `${skill[1]}-${base}`;
}

export function planCopies(files: string[]): Copy[] {
  const owners = new Map<string, string>();
  for (const file of files) {
    const name = uploadName(file);
    const other = owners.get(name);
    if (other !== undefined) throw new Error(`${other} and ${file} both upload as ${name}`);
    owners.set(name, file);
  }
  return files.map((file) => ({ name: uploadName(file), source: file }));
}

export function diffFolder(planned: Map<string, string>, current: Map<string, string>): FolderDiff {
  const changed: string[] = [];
  const added: string[] = [];
  for (const [name, content] of planned) {
    const before = current.get(name);
    if (before === undefined) added.push(name);
    else if (before !== content) changed.push(name);
  }
  const removed = [...current.keys()].filter((name) => !planned.has(name));
  return { changed, added, removed };
}

function skillMarkdown(touched: string[], atRef: string[]): string[] {
  const names = new Set(touched.map((file) => SKILL_FILE_RE.exec(file)?.[1]).filter((name) => name !== undefined));
  return atRef.filter((file) => {
    const skill = SKILL_FILE_RE.exec(file);
    return skill !== null && names.has(skill[1]) && file.endsWith('.md');
  });
}

const matchesAny = (file: string, globs: string[]) => globs.some((glob) => path.matchesGlob(file, glob));

const HOME_FILES = [CONFIG_PATH, CONTRACT_PATH];
const underDotFolder = (file: string) => file.startsWith('.agents/') || file.startsWith('.claude/');

function finish(files: string[], keep: (file: string) => boolean): string[] {
  return [...new Set(files)].filter((file) => keep(file) && !underDotFolder(file) && !HOME_FILES.includes(file)).sort();
}

export interface ProposalInput {
  touched: string[];
  listed: string[];
  atRef: string[];
  candidates: string[];
}

export function proposeCandidates({ touched, listed, atRef, candidates }: ProposalInput): string[] {
  const held = new Set(listed);
  const present = new Set(atRef);
  const matching = touched.filter((file) => matchesAny(file, candidates));
  return finish([...matching, ...skillMarkdown(touched, atRef)], (file) => present.has(file) && !held.has(file));
}

export function starterList(atRef: string[], touched: string[]): string[] {
  const matching = atRef.filter((file) => matchesAny(file, DEFAULT_CANDIDATES));
  return finish([...matching, ...skillMarkdown(touched, atRef)], () => true);
}
