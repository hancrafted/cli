import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { withoutGitVariables } from './git-environment.ts';

const execute = promisify(execFile);
const run = (command: string, args: string[], options: { environment: NodeJS.ProcessEnv; cwd?: string }) =>
  execute(command, args, { cwd: options.cwd, env: withoutGitVariables(options.environment) });
const SNAPSHOT_LIMIT_BYTES = 256 * 1024;
const NEVER_SNAPSHOT = ['.git', '.eval', '.github/hooks'];

export interface WorkspaceOptions {
  readonly repoRoot: string;
  readonly skill: string;
  readonly ref: string;
  readonly skillDir: string;
  readonly fixture?: string;
  readonly parent?: string;
  readonly environment: NodeJS.ProcessEnv;
}

export interface Workspace {
  readonly root: string;
  snapshot(): Promise<Record<string, string>>;
  remove(): Promise<void>;
}

async function archiveSkill(options: WorkspaceOptions, tarball: string): Promise<void> {
  try {
    await run(
      'git',
      [
        '-C',
        options.repoRoot,
        'archive',
        '--format=tar',
        `--output=${tarball}`,
        options.ref,
        `skills/${options.skill}`,
      ],
      { environment: options.environment },
    );
  } catch (error) {
    throw new Error(
      `cannot install ${options.skill} at ${options.ref}: ${error instanceof Error ? error.message : String(error)}`,
      {
        cause: error,
      },
    );
  }
}

async function installSkill(options: WorkspaceOptions, root: string): Promise<void> {
  const stage = path.join(root, '.eval', 'stage');
  await mkdir(stage, { recursive: true });
  const tarball = path.join(root, '.eval', 'skill.tar');
  await archiveSkill(options, tarball);
  await run('tar', ['-xf', tarball, '-C', stage], { environment: options.environment });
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

async function copyFixture(options: WorkspaceOptions, root: string): Promise<void> {
  const fixture = options.fixture ?? '';
  const skillFolder = `${options.skillDir}/${options.skill}`;
  if (existsSync(path.join(fixture, skillFolder))) {
    throw new Error(
      `fixture ${fixture} holds ${skillFolder}; the skill is installed from the ref, so the fixture must not carry it`,
    );
  }
  await cp(fixture, root, { recursive: true });
}

export async function createWorkspace(options: WorkspaceOptions): Promise<Workspace> {
  const root = await realpath(await mkdtemp(path.join(options.parent ?? tmpdir(), 'evals-')));
  try {
    await run('git', ['init', '-q'], { environment: options.environment, cwd: root });
    await installSkill(options, root);
    if (options.fixture !== undefined) await copyFixture(options, root);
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
