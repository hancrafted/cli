import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { under } from './absolute.pure.ts';
import { isGitVariable } from './git-environment.ts';
import { gitEnvironment } from './launcher.ts';
import type { SkillCollection, SkillInstall } from './skill-install.types.ts';

const SKILLS_CLI = 'skills@1.9.1';
const SKILLS_LOCK = 'skills-lock.json';
const SKILL_FILE = 'SKILL.md';
const NO_TELEMETRY = { DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' };
const ADD_TIMEOUT_MILLISECONDS = 5 * 60_000;

type InstallPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface InstallRequest {
  readonly repo: AbsolutePath;
  readonly ref: string;
  readonly install: SkillInstall;
  readonly skillDir: string;
  readonly agentId: string;
}

export interface Installed {
  readonly hidden: readonly string[];
  readonly reserved: readonly string[];
}

interface Command {
  readonly cwd: AbsolutePath;
  readonly commandLine: readonly string[];
  readonly environment?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds?: number;
}

async function output(ports: InstallPorts, { cwd, commandLine, environment, timeoutMilliseconds }: Command) {
  const [command = '', ...args] = commandLine;
  const result = await ports.proc.run({
    command,
    args,
    cwd,
    environment:
      environment === undefined
        ? gitEnvironment(ports.machine)
        : ports.machine.baseEnvironment(environment, isGitVariable),
    output: 'capture',
    timeoutMilliseconds,
  });
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `${command} ${args.join(' ')} exited with ${result.code}`);
  }
  return result.stdout.trim();
}

export async function execute(ports: InstallPorts, cwd: AbsolutePath, commandLine: readonly string[]): Promise<void> {
  await output(ports, { cwd, commandLine });
}

interface SingleRequest extends InstallRequest {
  readonly skill: string;
}

async function archiveSkill(ports: InstallPorts, request: SingleRequest, tarball: AbsolutePath): Promise<void> {
  try {
    const target = ['archive', '--format=tar', `--output=${tarball}`, request.ref, `skills/${request.skill}`];
    await execute(ports, request.repo, ['git', ...target]);
  } catch (error) {
    throw new Error(
      `cannot install ${request.skill} at ${request.ref}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

async function installSkill(ports: InstallPorts, request: SingleRequest, root: AbsolutePath): Promise<Installed> {
  const stage = under(root, '.eval', 'stage');
  ports.fs.makeDirectory(stage, false);
  const tarball = under(root, '.eval', 'skill.tar');
  await archiveSkill(ports, request, tarball);
  await execute(ports, root, ['tar', '-xf', tarball, '-C', stage]);
  const target = under(root, request.skillDir, request.skill);
  ports.fs.makeDirectory(under(root, request.skillDir), false);
  if (ports.fs.rename(under(stage, 'skills', request.skill), target) !== 'renamed') {
    throw new Error(`cannot install ${request.skill} at ${request.ref}: the archive holds no skills/${request.skill}`);
  }
  const folder = `${request.skillDir}/${request.skill}`;
  return { hidden: [folder], reserved: [folder] };
}

interface CollectionRequest extends InstallRequest {
  readonly collection: SkillCollection;
}

const foldersIn = (ports: InstallPorts, folder: AbsolutePath): string[] =>
  (ports.fs.list(folder) ?? [])
    .filter((entry) => entry.kind === 'directory')
    .map((entry) => entry.name)
    .sort();

async function extractCollection(ports: InstallPorts, request: CollectionRequest, root: AbsolutePath) {
  const { folder } = request.collection;
  const stage = under(root, '.eval', 'stage');
  ports.fs.makeDirectory(stage, false);
  const tarball = under(root, '.eval', 'skill.tar');
  const top = await output(ports, { cwd: request.repo, commandLine: ['git', 'rev-parse', '--show-toplevel'] });
  const archive = ['git', 'archive', '--format=tar', `--output=${tarball}`, request.ref, folder];
  await execute(ports, top as AbsolutePath, archive);
  await execute(ports, root, ['tar', '-xf', tarball, '-C', stage]);
  ports.fs.remove(tarball);
  return { stage, source: under(stage, folder) };
}

function leaveOut(ports: InstallPorts, source: AbsolutePath, collection: SkillCollection): void {
  const held = foldersIn(ports, source);
  const unknown = collection.except.filter((name) => !held.includes(name));
  if (unknown.length > 0) {
    throw new Error(`except names ${unknown.join(', ')}, which ${collection.folder} does not hold`);
  }
  for (const name of collection.except) ports.fs.remove(under(source, name));
}

interface HeldSkill {
  readonly name: string;
  readonly text: string;
}

const skillsIn = (ports: InstallPorts, folder: AbsolutePath): HeldSkill[] =>
  (ports.fs.list(folder) ?? []).flatMap(({ name }) => {
    const read = ports.fs.read(under(folder, name, SKILL_FILE));
    return read.kind === 'text' ? [{ name, text: read.text }] : [];
  });

function requireEverySkill(held: readonly HeldSkill[], installed: readonly HeldSkill[]): void {
  const unclaimed = installed.map(({ text }) => text);
  const missing = held.filter(({ text }) => {
    const at = unclaimed.indexOf(text);
    if (at !== -1) unclaimed.splice(at, 1);
    return at === -1;
  });
  if (missing.length === 0) return;
  const names = missing.map(({ name }) => name).sort();
  throw new Error(
    `${SKILLS_CLI} left out ${names.join(', ')}; check that the frontmatter of its ${SKILL_FILE} is valid and its name is not taken`,
  );
}

async function addCollection(ports: InstallPorts, request: CollectionRequest, root: AbsolutePath): Promise<void> {
  const { stage, source } = await extractCollection(ports, request, root);
  leaveOut(ports, source, request.collection);
  const held = skillsIn(ports, source);
  const add = ['npx', '--yes', SKILLS_CLI, 'add', source, '--skill', '*', '--agent', request.agentId, '--copy', '-y'];
  await output(ports, {
    cwd: root,
    commandLine: add,
    environment: NO_TELEMETRY,
    timeoutMilliseconds: ADD_TIMEOUT_MILLISECONDS,
  });
  requireEverySkill(held, skillsIn(ports, under(root, request.skillDir)));
  ports.fs.remove(stage);
}

async function installCollection(
  ports: InstallPorts,
  request: CollectionRequest,
  root: AbsolutePath,
): Promise<Installed> {
  try {
    await addCollection(ports, request, root);
  } catch (error) {
    throw new Error(
      `cannot install ${request.collection.folder} at ${request.ref}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  const installed = foldersIn(ports, under(root, request.skillDir)).map((name) => `${request.skillDir}/${name}`);
  return { hidden: [...installed, SKILLS_LOCK], reserved: [request.skillDir, SKILLS_LOCK] };
}

export function installSkills(ports: InstallPorts, request: InstallRequest, root: AbsolutePath): Promise<Installed> {
  const { install } = request;
  return install.kind === 'single'
    ? installSkill(ports, { ...request, skill: install.skill }, root)
    : installCollection(ports, { ...request, collection: install }, root);
}
