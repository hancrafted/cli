import { join } from 'node:path';
import type { AbsolutePath, Fs, Hash, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { apply } from './apply/apply.impure.ts';
import { planHarness } from './plan/plan-harness.impure.ts';
import type { Facts } from './detect/facts.types.ts';
import type { Action, Answers } from './plan/plan.types.ts';
import { folderState, SKILLS_FOLDER, skillFolderHash } from './update/skill-folder.pure.ts';
import { skillFiles } from './update/skill-folders.impure.ts';

export const GREENFIELD: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

export const SILENT: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

type Respond = (request: ProcessRequest) => ProcessResult | undefined;

export function recordingPorts<P extends Pick<Ports, 'proc'>>(
  real: P,
  calls: ProcessRequest[],
  respond: Respond = () => undefined,
): P {
  const run = async (request: ProcessRequest): Promise<ProcessResult> => {
    calls.push(request);
    return respond(request) ?? SILENT;
  };
  return { ...real, proc: { ...real.proc, run } };
}

interface HarnessRun {
  cwd: AbsolutePath;
  facts?: Facts;
  version?: string;
}

export async function runHarness(
  ports: Pick<Ports, 'assets' | 'fs' | 'proc' | 'machine'>,
  answers: Answers,
  { cwd, facts = GREENFIELD, version = '0.2.0' }: HarnessRun,
): Promise<{ actions: Action[]; notices: string[] }> {
  const actions = planHarness(ports, cwd, { answers, facts, version });
  const { notices } = await apply(actions, {
    ports,
    cwd,
    defaultBranch: facts.defaultBranch,
    interrupted: () => false,
    log: () => undefined,
  });
  return { actions, notices };
}

interface NpmConfig {
  readonly saveExact?: boolean;
  readonly savePrefix?: string;
}

const EXACT_VERSION = /^\d+\.\d+\.\d+/;

const RANGE = /^[~^]/;

function configLines(text: string | undefined): NpmConfig {
  const pairs = (text ?? '').split(/\r?\n/).flatMap((line) => {
    const match = /^\s*([a-z-]+)\s*=\s*(\S*)\s*$/.exec(line);
    return match === null ? [] : [[match[1], match[2]] as const];
  });
  const found = new Map(pairs);
  return {
    ...(found.has('save-exact') ? { saveExact: found.get('save-exact') === 'true' } : {}),
    ...(found.has('save-prefix') ? { savePrefix: found.get('save-prefix') } : {}),
  };
}

function flagsOf(args: readonly string[]): NpmConfig {
  return configLines(
    args
      .filter((arg) => arg.startsWith('--save-'))
      .map((arg) => (arg.includes('=') ? arg.slice(2) : `${arg.slice(2)}=true`))
      .join('\n'),
  );
}

function savedSpec(range: string, { saveExact = false, savePrefix = '^' }: NpmConfig): string {
  const resolved = EXACT_VERSION.exec(range.replace(RANGE, ''))?.[0] ?? '1.0.0';
  if (saveExact) return resolved;
  return RANGE.test(range) ? range : `${savePrefix}${resolved}`;
}

function readText(fs: Fs, path: string): string | undefined {
  const read = fs.read(path as AbsolutePath);
  return read.kind === 'text' ? read.text : undefined;
}

const readJson = (fs: Fs, path: string): Record<string, unknown> => {
  const text = readText(fs, path);
  return text === undefined ? {} : (JSON.parse(text) as Record<string, unknown>);
};

interface FakeTools {
  readonly fs: Fs;
  readonly hash: Hash;
}

function installDependencies({ fs }: FakeTools, { cwd, args }: ProcessRequest, userConfig: NpmConfig): void {
  const path = join(cwd, 'package.json');
  const manifest = readJson(fs, path);
  const dev = { ...((manifest.devDependencies as Record<string, string> | undefined) ?? {}) };
  const config = { ...userConfig, ...configLines(readText(fs, join(cwd, '.npmrc'))), ...flagsOf(args) };
  for (const spec of args.slice(1).filter((arg) => !arg.startsWith('--'))) {
    const at = spec.lastIndexOf('@');
    dev[at > 0 ? spec.slice(0, at) : spec] = savedSpec(at > 0 ? spec.slice(at + 1) : '', config);
  }
  const sorted = Object.fromEntries(Object.entries(dev).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.write(path as AbsolutePath, `${JSON.stringify({ ...manifest, devDependencies: sorted }, null, 2)}\n`);
}

interface LockEntry {
  readonly source?: string;
  readonly ref?: string;
  readonly commit?: string;
  readonly sourceType?: string;
  readonly computedHash?: string;
}

export const fakeSkillText = (name: string, entry: LockEntry): string =>
  `# ${name}\n\nInstalled from ${entry.source ?? 'nowhere'} at ${entry.commit ?? entry.ref ?? 'no ref'}.\n`;

export const fakeSkillHash = (name: string, entry: LockEntry, hash: Hash): string =>
  skillFolderHash([['SKILL.md', new TextEncoder().encode(fakeSkillText(name, entry))]], (data) => hash.sha256(data));

export function withFakeHashes(lockText: string, hash: Hash): string {
  const lock = JSON.parse(lockText) as { skills: Record<string, LockEntry> };
  const skills = Object.fromEntries(
    Object.entries(lock.skills).map(([name, entry]) => [
      name,
      { ...entry, computedHash: fakeSkillHash(name, entry, hash) },
    ]),
  );
  return `${JSON.stringify({ ...lock, skills }, null, 2)}\n`;
}

function installSkills({ fs, hash }: FakeTools, { cwd, args }: ProcessRequest): void {
  const force = args.includes('--force');
  const skills = (readJson(fs, join(cwd, 'skills-lock.json')).skills ?? {}) as Record<string, LockEntry>;
  for (const [name, entry] of Object.entries(skills)) {
    if (entry.sourceType === 'node_modules') continue;
    const folder = join(cwd, SKILLS_FOLDER, name) as AbsolutePath;
    const state = folderState(skillFiles(fs, folder), entry.computedHash, (data) => hash.sha256(data));
    if (!force && state === 'tracked') continue;
    fs.remove(folder);
    fs.makeDirectory(folder, false);
    fs.write(join(folder, 'SKILL.md') as AbsolutePath, fakeSkillText(name, entry));
  }
}

export function fakeInstalls(
  tools: FakeTools,
  { userConfig = {} }: { userConfig?: NpmConfig } = {},
): (request: ProcessRequest) => ProcessResult | undefined {
  return (request) => {
    if (request.command === 'npm' && request.args[0] === 'install') {
      installDependencies(tools, request, userConfig);
      return SILENT;
    }
    if (request.command === 'npx' && request.args.includes('experimental_install')) {
      installSkills(tools, request);
      return SILENT;
    }
    return undefined;
  };
}
