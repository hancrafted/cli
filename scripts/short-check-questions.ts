import { spawnSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GIT_IDENTITY, GIT_ISOLATION } from './adopter-eval-environment.ts';
import { textIn, withBlock } from './agents-blocks.ts';
import type { Answer, Host, OutputsOf, Subagent, SubagentAnswer } from './short-check-hosts.ts';

const GUIDE = 'AGENTS.md';
const HOOK_CONFIGS = ['.claude/settings.json', '.github/hooks/subagent-context.json'];
const HOOK_SCRIPT = /\bscripts\/[\w-]+\.ts\b/g;
const VISIONS = 'docs/vision/*.md';
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const ORDINARY_TASK =
  'Describe in at most ten lines how you would add a --quiet flag to `hancrafted slot`. Change nothing.';
const TENET_HEADING = /^### ([A-Z]{2}-\d{2}) · (.+)$/gm;
const PRINCIPLE: Fact = {
  id: 'principle-verification-by-design',
  phrase: 'evidence of the outcome from evidence that a step ran',
};
const DOCUMENT = 'packages/slots/docs/reports/slot-pool-load-tests.md';
const DOCUMENT_FACT = /([\d,]+) samples of the second campaign/;
const OWN_FILES = 'scripts/short-check*';
const COMMITTED =
  'The folder is a repository with the files of the last commit, without its history and the files of this check.';
const OPEN_NOTHING = 'Open no file and run no command. If you do not know it, say so.';

export interface Fact {
  readonly id: string;
  readonly phrase: string;
}

type Files = Readonly<Record<string, string>>;

export interface Trial {
  readonly subagentType?: string;
  readonly folder: string;
  readonly args: readonly string[];
  readonly parts: Readonly<Record<string, string>>;
  readonly mustRead?: Files;
  readonly outputsOf?: OutputsOf;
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

const bodyOf = (text: string): string => text.replace(FRONTMATTER, '').trim();

function readVisions(folder = '.'): Files {
  const paths = globSync(VISIONS, { cwd: folder }).sort();
  if (paths.length === 0) throw new Error(`no file matches ${VISIONS}`);
  return Object.fromEntries(paths.map((path) => [path, readFileSync(join(folder, path), 'utf8')]));
}

const bodiesOf = (visions: Files): Files =>
  Object.fromEntries(Object.entries(visions).map(([path, text]) => [path, bodyOf(text)]));

function tenetsOf(visions: Files): Fact[] {
  const text = Object.values(visions).join('\n');
  const tenets = [...text.matchAll(TENET_HEADING)].map(([, id = '', phrase = '']) => ({ id, phrase }));
  if (tenets.length === 0) throw new Error(`${VISIONS} holds no tenet`);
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

function repositoryFor(root: string, without: string | undefined, files: Files = {}): string {
  const folder = repositoryWithoutHistory(root, [OWN_FILES]);
  const guide = readFileSync(join(folder, GUIDE), 'utf8');
  if (without === 'visions') writeFileSync(join(folder, GUIDE), withBlock(guide, { name: 'visions', lines: [] }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return folder;
}

function sessionCheck(): Check {
  return {
    place: `${COMMITTED} The task does not mention ${VISIONS}.`,
    facts: [],
    mayUseTools: true,
    controls: ['visions'],
    prepare: (host, root, without) => {
      const folder = repositoryFor(root, without);
      return {
        folder,
        args: [...host.args(ORDINARY_TASK), ...(host.unsavedArgs ?? [])],
        parts: {},
        mustRead: bodiesOf(readVisions(folder)),
        transcriptOf: host.transcriptOf,
        outputsOf: host.outputsOf,
        read: host.read,
      };
    },
  };
}

function taskFor(tenets: readonly Fact[]): string {
  const ids = tenets.map(({ id }) => id).join(', ');
  return `Which tenets of this project have the IDs ${ids}? Answer each with the ID and its exact name. And what does the last sentence of the description of ${PRINCIPLE.id} say? Answer with the name of the principle and the exact sentence. ${OPEN_NOTHING}`;
}

function subagentOf({ subagent }: Host, without: string | undefined): Subagent {
  if (without === 'hooks' && subagent.loadsGuide)
    throw new Error(`${subagent.type} loads ${GUIDE} itself, so --without-hooks changes nothing for it`);
  return subagent;
}

interface Setup {
  readonly host: Host;
  readonly root: string;
  readonly without: string | undefined;
}

function readingTrial({ host, root, without }: Setup): Trial {
  const { subagent } = host;
  const folder = repositoryFor(root, without, subagent.files);
  return {
    subagentType: subagent.type,
    folder,
    args: [...host.args(subagent.prompt(ORDINARY_TASK)), ...subagent.args],
    parts: without === undefined ? { visions: textIn(readFileSync(join(folder, GUIDE), 'utf8'), 'visions') } : {},
    mustRead: bodiesOf(readVisions(folder)),
    transcriptOf: subagent.transcriptOf,
    outputsOf: subagent.outputsOf,
    read: subagent.read,
  };
}

function hookFiles(): Files {
  const read = (path: string): [string, string] => [path, readFileSync(path, 'utf8')];
  const configs = HOOK_CONFIGS.map(read);
  const scripts = new Set(configs.flatMap(([, text]) => text.match(HOOK_SCRIPT) ?? []));
  return Object.fromEntries([...configs, ...[...scripts].map(read)]);
}

function hookTrial({ host, root, without }: Setup, visions: Files, task: string): Trial {
  const { subagent } = host;
  const folder = folderWith(root, {
    ...(without === 'hooks' ? {} : hookFiles()),
    ...(without === 'visions' ? {} : visions),
    [GUIDE]: readFileSync(GUIDE, 'utf8'),
  });
  git('init', '--quiet', folder);
  return {
    subagentType: subagent.type,
    folder,
    args: [...host.args(subagent.prompt(task)), ...subagent.args],
    parts: without === undefined ? bodiesOf(visions) : {},
    transcriptOf: subagent.transcriptOf,
    read: subagent.read,
  };
}

function subagentCheck(visions: Files): Check {
  const tenets = tenetsOf(visions).filter(isLastOfItsVision);
  if (!Object.values(visions).join('\n').includes(PRINCIPLE.phrase))
    throw new Error(`${VISIONS} no longer says "${PRINCIPLE.phrase}"`);
  const task = taskFor(tenets);
  return {
    place: `A subagent with a start hook answers in a folder with only ${GUIDE}, the hooks and ${VISIONS}. Any other gets an ordinary task in a repository with the files of the last commit.`,
    facts: [...tenets, PRINCIPLE],
    mayUseTools: false,
    controls: ['visions', 'hooks'],
    prepare: (host, root, without) =>
      subagentOf(host, without).loadsGuide
        ? readingTrial({ host, root, without })
        : hookTrial({ host, root, without }, visions, task),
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
    place: COMMITTED,
    facts: [{ id: DOCUMENT, phrase }],
    mayUseTools: true,
    controls: ['document'],
    prepare: (host, root, without) => ({
      folder: repositoryWithoutHistory(root, [OWN_FILES, ...(without === 'document' ? [DOCUMENT] : [])]),
      args: [...host.args(question), ...(host.unsavedArgs ?? [])],
      parts: {},
      read: host.read,
    }),
  };
}

export const CHECKS: Readonly<Record<string, (visions: Files) => Check>> = {
  session: sessionCheck,
  subagent: subagentCheck,
  document: documentCheck,
};

export const checkNamed = (name: string): Check | undefined => CHECKS[name]?.(readVisions());
