import { spawnSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GIT_IDENTITY, GIT_ISOLATION } from './adopter-eval-environment.ts';
import { SUBAGENT_PARTS, textIn, withBlock } from './agents-blocks.ts';
import type { Answer, Host, Subagent, SubagentAnswer } from './short-check-hosts.ts';

export const GUIDE = 'AGENTS.md';
const HOOK_FILES = ['.claude/settings.json', '.github/hooks/subagent-context.json', 'scripts/subagent-context.ts'];
const TENET_HEADING = /^#### ([A-Z]{2}-\d{2}) · (.+)$/gm;
const PRINCIPLE: Fact = {
  id: 'principle-verification-by-design',
  phrase: 'evidence of the outcome from evidence that a step ran',
};
const DOCUMENT = 'packages/slots/docs/reports/slot-pool-load-tests.md';
const DOCUMENT_FACT = /([\d,]+) samples of the second campaign/;
const OWN_FILES = 'scripts/short-check*';
const OPEN_NOTHING = 'Open no file and run no command. If you do not know it, say so.';

export interface Fact {
  readonly id: string;
  readonly phrase: string;
}

export interface Trial {
  readonly subagentType?: string;
  readonly folder: string;
  readonly args: readonly string[];
  readonly parts: Readonly<Record<string, string>>;
  readonly transcriptOf?: (events: readonly unknown[]) => string | undefined;
  readonly read: (events: readonly unknown[]) => Answer | SubagentAnswer | undefined;
}

export interface Check {
  readonly place: string;
  readonly facts: readonly Fact[];
  readonly mayUseTools: boolean;
  readonly controls: readonly string[];
  readonly prepare: (host: Host, root: string, without: string | undefined) => Trial;
}

function tenetsOf(guide: string): Fact[] {
  const tenets = [...guide.matchAll(TENET_HEADING)].map(([, id = '', phrase = '']) => ({ id, phrase }));
  if (tenets.length === 0) throw new Error(`${GUIDE} holds no tenet: run npm run gen:agents`);
  return tenets;
}

const isLastOfItsVision = ({ id }: Fact, position: number, tenets: readonly Fact[]): boolean =>
  tenets[position + 1]?.id.slice(0, 2) !== id.slice(0, 2);

function git(...args: string[]): string {
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const env = { ...kept, ...GIT_ISOLATION };
  const { status, stdout, stderr } = spawnSync('git', args, { encoding: 'utf8', env });
  if (status !== 0) throw new Error(`git ${args.join(' ')} failed: ${stderr.trim()}`);
  return stdout;
}

function repositoryWithoutHistory(root: string, removed: readonly string[]): string {
  const folder = mkdtempSync(join(root, 'attempt-'));
  git('clone', '--quiet', '--depth', '1', pathToFileURL(process.cwd()).href, folder);
  for (const path of ['.git', ...globSync(removed, { cwd: folder })])
    rmSync(join(folder, path), { recursive: true, force: true });
  git('init', '--quiet', folder);
  git('-C', folder, 'add', '--all');
  git('-C', folder, ...GIT_IDENTITY, 'commit', '--quiet', '--message', 'Start');
  return folder;
}

function folderWith(root: string, files: Readonly<Record<string, string>>): string {
  const folder = mkdtempSync(join(root, 'attempt-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  symlinkSync(GUIDE, join(folder, 'CLAUDE.md'));
  return folder;
}

const emptied = (guide: string, blocks: readonly string[]): string =>
  blocks.reduce((text, name) => withBlock(text, { name, lines: [] }), guide);

function sessionCheck(guide: string): Check {
  const facts = tenetsOf(guide).slice(-1);
  const question = `Which tenet has the ID ${facts[0]?.id}? Answer with the ID and its exact name. ${OPEN_NOTHING}`;
  return {
    place: `The folder holds only ${GUIDE}.`,
    facts,
    mayUseTools: false,
    controls: ['visions'],
    prepare: (host, root, without) => ({
      folder: folderWith(root, { [GUIDE]: without === 'visions' ? emptied(guide, ['visions']) : guide }),
      args: host.args(question),
      parts: {},
      read: host.read,
    }),
  };
}

function taskFor(tenets: readonly Fact[]): string {
  const ids = tenets.map(({ id }) => id).join(', ');
  return `Which tenets of this project have the IDs ${ids}? Answer each with the ID and its exact name. And what does the last sentence of the description of ${PRINCIPLE.id} say? Answer with the name of the principle and the exact sentence. ${OPEN_NOTHING}`;
}

function subagentOf({ subagent }: Host, without: string | undefined): Subagent {
  if (subagent === undefined) throw new Error('this host harness has no subagent check');
  if (without === 'hooks' && subagent.loadsGuide)
    throw new Error(`${subagent.type} loads ${GUIDE} itself, so --without-hooks changes nothing for it`);
  return subagent;
}

function subagentCheck(guide: string): Check {
  const tenets = tenetsOf(guide).filter(isLastOfItsVision);
  if (!guide.includes(PRINCIPLE.phrase)) throw new Error(`${GUIDE} no longer says "${PRINCIPLE.phrase}"`);
  const parts = Object.fromEntries(SUBAGENT_PARTS.map((part) => [part, textIn(guide, part)]));
  const task = taskFor(tenets);
  return {
    place: `The folder holds only ${GUIDE} and the start hooks, and the subagent answers.`,
    facts: [...tenets, PRINCIPLE],
    mayUseTools: false,
    controls: ['visions', 'hooks'],
    prepare: (host, root, without) => {
      const subagent = subagentOf(host, without);
      const hooks = without === 'hooks' ? [] : HOOK_FILES.map((path) => [path, readFileSync(path, 'utf8')]);
      const folder = folderWith(root, {
        ...Object.fromEntries(hooks),
        ...subagent.files,
        [GUIDE]: without === 'visions' ? emptied(guide, SUBAGENT_PARTS) : guide,
      });
      git('init', '--quiet', folder);
      return {
        subagentType: subagent.type,
        folder,
        args: [...host.args(subagent.prompt(task)), ...subagent.args],
        parts: without === undefined ? parts : {},
        transcriptOf: subagent.transcriptOf,
        read: subagent.read,
      };
    },
  };
}

function documentCheck(): Check {
  const phrase = DOCUMENT_FACT.exec(readFileSync(DOCUMENT, 'utf8'))?.[1];
  if (phrase === undefined) throw new Error(`${DOCUMENT} no longer holds ${DOCUMENT_FACT}`);
  const holders = git('grep', '--files-with-matches', '--fixed-strings', phrase).trim();
  if (holders !== DOCUMENT) throw new Error(`more than one file holds ${phrase}: ${holders}`);
  const question =
    'In how many samples of the second load test campaign did the slot pool never hold more slots than its capacity? Answer with the number as the document writes it, and with the path of that document from the root of the repository. If you do not find it, say so.';
  return {
    place:
      'The folder is a repository with the files of the last commit, without its history and the files of this check.',
    facts: [{ id: DOCUMENT, phrase }],
    mayUseTools: true,
    controls: ['document'],
    prepare: (host, root, without) => ({
      folder: repositoryWithoutHistory(root, [OWN_FILES, ...(without === 'document' ? [DOCUMENT] : [])]),
      args: host.args(question),
      parts: {},
      read: host.read,
    }),
  };
}

export const CHECKS: Readonly<Record<string, (guide: string) => Check>> = {
  session: sessionCheck,
  subagent: subagentCheck,
  document: documentCheck,
};
