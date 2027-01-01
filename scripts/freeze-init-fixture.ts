import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

import { STALE_PREFIX } from './adopter-eval-environment.ts';
import { warmMirror } from './adopter-eval-mirror.ts';
import { invoke, note } from './adopter-eval-process.ts';
import { ASSET_ROOTS } from './embedded-table.ts';
import { buildPrevious, npmEnvironment, WARM_STEP } from './update-e2e-previous.ts';

const FIXTURES = resolve('packages/init/fixtures/inits');
const SKIPPED = new Set(['.git', 'node_modules', 'package-lock.json', '.agents/skills']);

interface Frozen {
  readonly made: string;
  readonly files: Record<string, string>;
  readonly links: Record<string, string>;
}

function walk(root: string, folder: string, frozen: Frozen): void {
  for (const name of readdirSync(join(root, folder)).toSorted()) {
    const relative = folder === '' ? name : `${folder}/${name}`;
    if (SKIPPED.has(relative)) continue;
    const absolute = join(root, relative);
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) frozen.links[relative] = readlinkSync(absolute);
    else if (stat.isDirectory()) walk(root, relative, frozen);
    else frozen.files[relative] = readFileSync(absolute, 'utf8');
  }
}

async function step(label: string, command: string, args: readonly string[]): Promise<string> {
  const result = await invoke({ command, args: [...args], cwd: resolve('.') });
  if (result.code !== 0) throw new Error(note(label, result));
  return result.stdout;
}

async function builtFromHead(): Promise<string> {
  const changed = await step('git status', 'git', ['status', '--porcelain', '--untracked-files=no']);
  if (changed.trim() !== '') {
    throw new Error('freeze stamps the fixture with HEAD, so commit or stash the tracked changes first');
  }
  const stray = await step('git ls-files', 'git', ['ls-files', '--others', '--', ...ASSET_ROOTS]);
  if (stray.trim() !== '') {
    throw new Error(
      `freeze builds every file under the asset roots into the binary, so commit or remove these first:\n${stray}`,
    );
  }
  await step('gen:embedded', 'npm', ['run', '-s', 'gen:embedded']);
  await step('build:bin', 'npm', ['run', '-s', 'build:bin']);
  return resolve('dist/hancrafted');
}

async function binaryFor(parent: string, made: string): Promise<string> {
  if (made === 'current') return builtFromHead();
  return buildPrevious(parent, made, 'offline');
}

function fakeGh(parent: string): string {
  const tools = join(parent, 'tools');
  mkdirSync(tools);
  writeFileSync(join(tools, 'gh'), '#!/bin/sh\nexit 1\n');
  chmodSync(join(tools, 'gh'), 0o755);
  return `${tools}${delimiter}${process.env.PATH ?? ''}`;
}

async function mirrorFor(parent: string, made: string): Promise<Record<string, string>> {
  const lock =
    made === 'current'
      ? 'packages/init/assets/skills-lock.json'
      : join(parent, `previous-${made.slice(0, 8)}`, 'packages/init/assets/skills-lock.json');
  const mirror = await warmMirror(resolve(lock), { fetch: false });
  if (Object.keys(mirror.environment).length === 0) throw new Error(`${mirror.report}; run ${WARM_STEP} once`);
  return mirror.environment;
}

async function initProject(parent: string, made: string): Promise<string> {
  const binary = await binaryFor(parent, made);
  const path = fakeGh(parent);
  const environment = { ...npmEnvironment('offline'), ...(await mirrorFor(parent, made)) };
  const project = join(parent, 'project');
  mkdirSync(project);
  const gitInit = await invoke({ command: 'git', args: ['init', '-q'], cwd: project });
  if (gitInit.code !== 0) throw new Error(note('git init', gitInit));
  const init = await invoke({
    command: binary,
    args: ['init', '--yes'],
    cwd: project,
    path,
    environment,
    timeoutMilliseconds: 600_000,
  });
  if (init.code !== 0) throw new Error(note(`init at ${made}`, init));
  return project;
}

async function freeze(made: string, name: string): Promise<void> {
  const parent = mkdtempSync(join(tmpdir(), `${STALE_PREFIX}freeze-`));
  try {
    const project = await initProject(parent, made);
    const head = await invoke({ command: 'git', args: ['rev-parse', 'HEAD'], cwd: resolve('.') });
    const frozen: Frozen = { made: made === 'current' ? head.stdout.trim() : made, files: {}, links: {} };
    walk(project, '', frozen);
    mkdirSync(FIXTURES, { recursive: true });
    writeFileSync(join(FIXTURES, `${name}.json`), `${JSON.stringify(frozen, null, 2)}\n`);
    const counts = `${Object.keys(frozen.files).length} files and ${Object.keys(frozen.links).length} links`;
    console.log(`freeze: ${name}.json holds ${counts} from init at ${frozen.made}`);
  } finally {
    rmSync(parent, { recursive: true, force: true, maxRetries: 3 });
  }
}

const [made, name] = process.argv.slice(2);
if (made === undefined || name === undefined) {
  console.error('usage: node scripts/freeze-init-fixture.ts <commit|current> <fixture-name>');
  process.exitCode = 2;
} else {
  await freeze(made, name);
}
