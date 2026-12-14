import { join } from 'node:path';
import type { AbsolutePath, Fs, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { apply } from './apply/apply.impure.ts';
import { planHarness } from './plan/plan-harness.impure.ts';
import type { Facts } from './detect/facts.types.ts';
import type { Action, Answers } from './plan/plan.types.ts';
import type { FileAccess } from './update/file-access.types.ts';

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

const EXACT_VERSION = /^\d+\.\d+\.\d+/;

function savedRange(range: string): string {
  if (EXACT_VERSION.test(range)) return `~${range}`;
  return /^[~^]/.test(range) ? range : '~1.0.0';
}

const readJson = (files: FileAccess, path: string): Record<string, unknown> => {
  const text = files.read(path);
  return text === undefined ? {} : (JSON.parse(text) as Record<string, unknown>);
};

function installDependencies(files: FileAccess, cwd: string, specs: readonly string[]): void {
  const path = join(cwd, 'package.json');
  const manifest = readJson(files, path);
  const dev = { ...((manifest.devDependencies as Record<string, string> | undefined) ?? {}) };
  for (const spec of specs) {
    const at = spec.lastIndexOf('@');
    dev[at > 0 ? spec.slice(0, at) : spec] = savedRange(at > 0 ? spec.slice(at + 1) : '');
  }
  const sorted = Object.fromEntries(Object.entries(dev).sort(([a], [b]) => (a < b ? -1 : 1)));
  files.write(path, `${JSON.stringify({ ...manifest, devDependencies: sorted }, null, 2)}\n`);
}

function installSkills(files: FileAccess, cwd: string, force: boolean): void {
  const lock = readJson(files, join(cwd, 'skills-lock.json'));
  const skills = (lock.skills ?? {}) as Record<string, { computedHash?: string }>;
  for (const [name, entry] of Object.entries(skills)) {
    const path = join(cwd, '.agents/skills', name, 'SKILL.md');
    if (force || files.read(path) === undefined) files.write(path, `${entry.computedHash ?? name}\n`);
  }
}

export function fakeInstalls(files: FileAccess): (request: ProcessRequest) => ProcessResult | undefined {
  return ({ command, args, cwd }) => {
    if (command === 'npm' && args[0] === 'install') {
      installDependencies(
        files,
        cwd,
        args.slice(1).filter((arg) => !arg.startsWith('--')),
      );
      return SILENT;
    }
    if (command === 'npx' && args.includes('experimental_install')) {
      installSkills(files, cwd, args.includes('--force'));
      return SILENT;
    }
    return undefined;
  };
}

export function realFileAccess(fs: Fs): FileAccess {
  return {
    read(path) {
      const read = fs.read(path as AbsolutePath);
      return read.kind === 'text' ? read.text : undefined;
    },
    write(path, text) {
      fs.makeDirectory(join(path, '..') as AbsolutePath, false);
      fs.write(path as AbsolutePath, text);
    },
  };
}
