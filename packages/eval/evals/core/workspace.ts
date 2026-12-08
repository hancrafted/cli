import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { withoutGitVariables } from './git-environment.ts';

const execute = promisify(execFile);
const run = (command: string, args: string[], options: { cwd?: string } = {}) =>
  execute(command, args, { ...options, env: withoutGitVariables(process.env) });
const SNAPSHOT_LIMIT_BYTES = 256 * 1024;
const NEVER_SNAPSHOT = ['.git', '.eval', '.github/hooks'];

export interface WorkspaceOptions {
  readonly repoRoot: string;
  readonly skill: string;
  readonly ref: string;
  readonly skillDir: string;
  readonly fixture?: string;
  readonly parent?: string;
}

export interface Workspace {
  readonly root: string;
  snapshot(): Promise<Record<string, string>>;
  remove(): Promise<void>;
}

async function installSkill(options: WorkspaceOptions, root: string): Promise<void> {
  const stage = path.join(root, '.eval', 'stage');
  await mkdir(stage, { recursive: true });
  const tarball = path.join(root, '.eval', 'skill.tar');
  try {
    await run('git', [
      '-C',
      options.repoRoot,
      'archive',
      '--format=tar',
      `--output=${tarball}`,
      options.ref,
      `skills/${options.skill}`,
    ]);
  } catch (error) {
    throw new Error(
      `cannot install ${options.skill} at ${options.ref}: ${error instanceof Error ? error.message : String(error)}`,
      {
        cause: error,
      },
    );
  }
  await run('tar', ['-xf', tarball, '-C', stage]);
  const target = path.join(root, options.skillDir, options.skill);
  await mkdir(path.dirname(target), { recursive: true });
  await rename(path.join(stage, 'skills', options.skill), target);
}

function isHidden(relative: string, skillRoot: string): boolean {
  return [...NEVER_SNAPSHOT, skillRoot].some((hidden) => relative === hidden || relative.startsWith(`${hidden}/`));
}

async function collect(root: string, skillRoot: string, directory = root): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    const relative = path.relative(root, full).split(path.sep).join('/');
    if (isHidden(relative, skillRoot)) continue;
    if (entry.isDirectory()) Object.assign(files, await collect(root, skillRoot, full));
    else if ((await stat(full)).size <= SNAPSHOT_LIMIT_BYTES) files[relative] = await readFile(full, 'utf8');
  }
  return files;
}

export async function createWorkspace(options: WorkspaceOptions): Promise<Workspace> {
  const root = await mkdtemp(path.join(options.parent ?? tmpdir(), 'evals-'));
  try {
    await run('git', ['init', '-q'], { cwd: root });
    if (options.fixture !== undefined) await cp(options.fixture, root, { recursive: true });
    await installSkill(options, root);
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
  const skillRoot = `${options.skillDir}/${options.skill}`;
  return {
    root,
    snapshot: () => collect(root, skillRoot),
    remove: () => rm(root, { recursive: true, force: true }),
  };
}
