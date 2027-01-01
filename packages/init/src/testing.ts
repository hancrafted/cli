import { join } from 'node:path';

import type { AbsolutePath, Fs, Hash, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';

import { apply } from './apply/apply.impure.ts';
import type { Facts } from './detect/facts.types.ts';
import { planHarness } from './plan/plan-harness.impure.ts';
import type { Action, Answers } from './plan/plan.types.ts';
import { installSkills } from './update/fake-skills.impure.ts';

export { fakeSkillHash, fakeSkillText, withFakeHashes } from './update/fake-skills.impure.ts';

export const GREENFIELD: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  localCommentSettings: [],
  gitFolder: '',
  packSource: 'binary',
  existing: [],
};

const NO_GLOBAL_GIT_CONFIG = '/dev/null';

const pinnedGitConfig = (globalConfig: string): Record<string, string> => ({
  GIT_CONFIG_GLOBAL: globalConfig,
  GIT_CONFIG_NOSYSTEM: '1',
});

export function gitTestEnvironment(variables: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const kept = Object.entries(variables).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && !entry[0].startsWith('GIT_'),
  );
  return { ...Object.fromEntries(kept), ...pinnedGitConfig(NO_GLOBAL_GIT_CONFIG) };
}

export function withPinnedGitConfig<P extends Pick<Ports, 'machine'>>(
  ports: P,
  globalConfig: string = NO_GLOBAL_GIT_CONFIG,
): P {
  const { machine } = ports;
  const pins = pinnedGitConfig(globalConfig);
  const baseEnvironment: typeof machine.baseEnvironment = (extra = {}, omit) =>
    machine.baseEnvironment({ ...pins, ...extra }, omit);
  return { ...ports, machine: { ...machine, baseEnvironment } };
}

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

const MAJOR_ONLY = /^\d+$/;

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

function resolvedVersion(bare: string): string {
  if (MAJOR_ONLY.test(bare)) return `${bare}.0.0`;
  return EXACT_VERSION.exec(bare)?.[0] ?? '1.0.0';
}

function savedSpec(range: string, { saveExact = false, savePrefix = '^' }: NpmConfig): string {
  const resolved = resolvedVersion(range.replace(RANGE, ''));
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
