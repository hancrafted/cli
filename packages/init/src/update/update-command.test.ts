import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, AssetId, Assets, ExitCode, InterruptSignal, Io, ProcessRequest } from '@hancrafted/kernel';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createInitCommand, createUpdateCommand } from '../index.ts';
import { canonical } from './canonical.pure.ts';
import { digester } from './digest.pure.ts';
import { inject } from './inject.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Locator } from './part.types.ts';

interface Outcome {
  code: ExitCode;
  out: string;
  err: string;
  writes: string[];
  foreign: ProcessRequest[];
}

interface Behaviour {
  assets?: Assets;
  version?: string;
  onWrite?: (path: string, fire: (signal: InterruptSignal) => void) => void;
  failWrite?: (path: string) => boolean;
  failRemove?: (path: string) => boolean;
}

const VERSION = '9.9.9';

const CURRENT = treeAssets(sourceTreeRoot());

const GRADER_ASSET = 'packages/init/assets/grader-kit/graders/verdict.pure.ts.asset';

const GRADER_FILE = 'evals/harness/graders/verdict.pure.ts';

const SEED_ASSET = 'packages/adr/packs/rules.d.ts';

const SEED_FILE = '.archgate/rules.d.ts';

function assetsWith(overrides: Readonly<Record<string, (text: string) => string>>): Assets {
  return {
    list: (prefix) => CURRENT.list(prefix),
    text: (id: AssetId) => (overrides[id] ?? ((text: string) => text))(CURRENT.text(id)),
  };
}

const CURRENT_ASSETS: Assets = assetsWith({});

const assetsWithout = (dropped: string): Assets => ({
  list: (prefix) => CURRENT.list(prefix).filter((id) => id !== dropped),
  text: (id: AssetId) => CURRENT.text(id),
});

const cleanEnvironment = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && !entry[0].startsWith('GIT_'),
    ),
  );

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

function commitAll(cwd: string, message = 'commit'): void {
  git(cwd, 'add', '-A');
  git(
    cwd,
    '-c',
    'user.email=t@example.com',
    '-c',
    'user.name=t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '-m',
    message,
  );
}

const SILENT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

function portsFor(behaviour: Behaviour, writes: string[], foreign: ProcessRequest[]) {
  const real = nodePorts(behaviour.assets ?? CURRENT_ASSETS);
  const handlers: ((signal: InterruptSignal) => void)[] = [];
  const fire = (signal: InterruptSignal): void => handlers.forEach((handler) => handler(signal));
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    foreign.push(request);
    return SILENT;
  };
  const write = (path: AbsolutePath, text: string, mode?: number): void => {
    if (behaviour.failWrite?.(path) === true) throw new Error(`disk refused ${path}`);
    writes.push(path);
    real.fs.write(path, text, mode);
    behaviour.onWrite?.(path, fire);
  };
  const onInterrupt = (handler: (signal: InterruptSignal) => void) => {
    handlers.push(handler);
    return () => undefined;
  };
  const remove = (path: AbsolutePath): void => {
    if (behaviour.failRemove?.(path) === true) throw new Error(`disk refused to remove ${path}`);
    real.fs.remove(path);
  };
  return {
    ...real,
    machine: { ...real.machine, onInterrupt },
    proc: { ...real.proc, run },
    fs: { ...real.fs, write, remove },
  };
}

type Factory = typeof createInitCommand | typeof createUpdateCommand;

async function drive(
  { command, cwd, argv }: { command: 'init' | 'update'; cwd: string; argv: string[] },
  behaviour: Behaviour,
): Promise<Outcome> {
  const writes: string[] = [];
  const foreign: ProcessRequest[] = [];
  const ports = portsFor(behaviour, writes, foreign);
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const make: Factory = command === 'init' ? createInitCommand : createUpdateCommand;
  const code = await make(ports, { version: behaviour.version ?? VERSION }).run(argv, io, cwd as AbsolutePath);
  return { code, out, err, writes, foreign };
}

const runUpdate = (cwd: string, argv: string[] = [], behaviour: Behaviour = {}): Promise<Outcome> =>
  drive({ command: 'update', cwd, argv }, behaviour);

function makeTemplate(root: string, name: string, behaviour: Behaviour = {}): Promise<string> {
  const cwd = join(root, name);
  mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '--quiet', '-b', 'main');
  return drive({ command: 'init', cwd, argv: ['--yes'] }, behaviour).then(({ code, err }) => {
    if (code !== 0) throw new Error(`init exited ${code}: ${err}`);
    commitAll(cwd, 'init');
    return cwd;
  });
}

function makeRoot(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'update-')));
}

function copyOf(template: string, root: string, name: string): string {
  const cwd = join(root, name);
  cpSync(template, cwd, { recursive: true, verbatimSymlinks: true });
  return cwd;
}

const removeRoot = (root: string): void => rmSync(root, { recursive: true, force: true });

const read = (cwd: string, relative: string): string => readFileSync(join(cwd, relative), 'utf8');

const write = (cwd: string, relative: string, text: string): void => {
  mkdirSync(join(cwd, relative, '..'), { recursive: true });
  writeFileSync(join(cwd, relative), text);
};

function snapshot(cwd: string, folder = ''): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(join(cwd, folder), { withFileTypes: true })) {
    const relative = folder === '' ? entry.name : `${folder}/${entry.name}`;
    if (relative === '.git') continue;
    if (lstatSync(join(cwd, relative)).isSymbolicLink()) found[relative] = `-> ${readlinkSync(join(cwd, relative))}`;
    else if (entry.isDirectory()) Object.assign(found, snapshot(cwd, relative));
    else found[relative] = read(cwd, relative);
  }
  return found;
}

function recordAs(cwd: string, locator: Locator, text: string | undefined): void {
  const path = join(cwd, '.hancrafted/manifest.json');
  const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
  const digest = digester(nodePorts(CURRENT_ASSETS).hash);
  const key = partKey(locator);
  const rest = Object.fromEntries(Object.entries(manifest.parts).filter(([name]) => name !== key));
  const entry =
    text === undefined ? {} : { [key]: { policy: 'tool' as const, digest: digest(canonical(locator, text)) } };
  writeFileSync(path, serializeManifest({ ...manifest, parts: { ...rest, ...entry } }));
}

const NEXT = '9.9.10';

const SELF_SIGNALLING_UPDATE = `
import { nodePorts, sourceTreeRoot, treeAssets } from ${JSON.stringify(pathToFileURL(join(sourceTreeRoot(), 'packages/host/src/index.ts')).href)};
import { createUpdateCommand } from ${JSON.stringify(pathToFileURL(join(sourceTreeRoot(), 'packages/init/src/index.ts')).href)};
const real = nodePorts(treeAssets(sourceTreeRoot()));
let sent = false;
const write = (path, text, mode) => {
  real.fs.write(path, text, mode);
  if (!sent) { sent = true; process.kill(process.pid, process.argv[1]); }
};
const run = (request) => request.command === 'git' ? real.proc.run(request) : Promise.resolve({ code: 0, stdout: '', stderr: '', milliseconds: 0 });
const ports = { ...real, fs: { ...real.fs, write }, proc: { ...real.proc, run } };
const io = { out: (text) => process.stdout.write(text), err: (text) => process.stderr.write(text), readStdin: async () => '' };
process.exitCode = await createUpdateCommand(ports, { version: '${NEXT}' }).run(['--force'], io, process.cwd());
`;

function updateSignalledAtFirstWrite(cwd: string, signal: InterruptSignal): { code: number | null; err: string } {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', SELF_SIGNALLING_UPDATE, signal], {
    cwd,
    encoding: 'utf8',
    env: cleanEnvironment(),
  });
  return { code: result.status, err: result.stderr };
}

const OLDER_SEED = assetsWith({ [SEED_ASSET]: (text) => `${text}declare const older: 1;\n` });

const LOCK_ASSET = 'packages/init/assets/skills-lock.json';

const OLDER_LOCK = assetsWith({ [LOCK_ASSET]: (text) => text.replace('"version": 2', '"version": 1') });

const OLDER_BOTH = assetsWith({
  [GRADER_ASSET]: (text) => `${text}export const older = 1;\n`,
  [SEED_ASSET]: (text) => `${text}declare const older: 1;\n`,
});

let root: string;
let current: string;
let olderBoth: string;
let olderSeed: string;
let withoutGrader: string;
let olderLock: string;
let cwd: string;
let counter = 0;

beforeAll(async () => {
  root = makeRoot();
  current = await makeTemplate(root, 'current');
  olderBoth = await makeTemplate(root, 'older-both', { assets: OLDER_BOTH });
  olderSeed = await makeTemplate(root, 'older-seed', { assets: OLDER_SEED });
  withoutGrader = await makeTemplate(root, 'without-grader', { assets: assetsWithout(GRADER_ASSET) });
  olderLock = await makeTemplate(root, 'older-lock', { assets: OLDER_LOCK });
}, 240_000);

afterAll(() => removeRoot(root));

beforeEach(() => {
  counter += 1;
  cwd = copyOf(current, root, `case-${counter}`);
});

const useCopyOf = (template: string): void => {
  counter += 1;
  cwd = copyOf(template, root, `case-${counter}`);
};

const status = (): string => git(cwd, 'status', '--porcelain');

const OXLINT = '.oxlintrc.json';

const VERIFY_SCRIPT = relPath('package.json');

const GRADER_REPLACE = `replace file:${GRADER_FILE}`;

const VERSION_REPLACE = 'replace json:harness.config.json#/hancraftedVersion';

const SEED_OFFER = `offer file:${SEED_FILE}`;

const OLDER_SEED_LINE = '-declare const older: 1;';

const OLDER_GRADER_LINE = '-export const older = 1;';

describe('success cases', () => {
  describe('a repo made by this binary', () => {
    it('writes nothing and runs no effect on a second run', async () => {
      // ARRANGE
      const inSync = /already at 9\.9\.9/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toMatch(inSync);
      expect(outcome.writes).toEqual([]);
      expect(outcome.foreign).toEqual([]);
    });

    it('exits 0 from --check with nothing written', async () => {
      // ARRANGE
      const args = ['--check'];
      // ACT
      const outcome = await runUpdate(cwd, args);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toEqual([]);
    });

    it('reads a CRLF checkout of a tool file as the same text, not an edit', async () => {
      // ARRANGE
      write(cwd, OXLINT, read(cwd, OXLINT).replaceAll('\n', '\r\n'));
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a repo made by an older binary', () => {
    const makeOlder = (): void => {
      useCopyOf(olderBoth);
      write(cwd, 'legacy/old.txt', 'retired file\n');
      recordAs(cwd, { kind: 'file', path: relPath('legacy/old.txt') }, 'retired file\n');
      recordAs(cwd, { kind: 'file', path: relPath(OXLINT) }, undefined);
      rmSync(join(cwd, OXLINT));
      const manifest = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      manifest.scripts.verify = 'old verify';
      write(cwd, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
      recordAs(cwd, { kind: 'json', path: VERIFY_SCRIPT, pointer: '/scripts/verify' }, '"old verify"');
      commitAll(cwd);
    };

    it('lists replace, create, delete and offer lines and writes none of the seed', async () => {
      // ARRANGE
      makeOlder();
      const seedBefore = read(cwd, SEED_FILE);
      const lines = [
        GRADER_REPLACE,
        VERSION_REPLACE,
        'create file:.oxlintrc.json',
        'delete file:legacy/old.txt',
        'replace json:package.json#/scripts/verify',
        SEED_OFFER,
        OLDER_SEED_LINE,
      ];
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      for (const line of lines) expect(outcome.out).toContain(line);
      expect(read(cwd, SEED_FILE)).toBe(seedBefore);
    });

    it('converges on a fresh render with the same manifest, then writes nothing', async () => {
      // ARRANGE
      makeOlder();
      const fresh = await makeTemplate(join(root, `fresh-${counter}`), 'older-both', { version: NEXT });
      // ACT
      const first = await runUpdate(cwd, ['--force'], { version: NEXT });
      commitAll(cwd);
      const second = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(first.code).toBe(0);
      expect(snapshot(cwd)).toEqual(snapshot(fresh));
      expect(readdirSync(cwd)).not.toContain('legacy');
      expect(second.code).toBe(0);
      expect(second.writes).toEqual([]);
    });

    it('exits 1 from --check on a clean tree with drift and writes nothing', async () => {
      // ARRANGE
      makeOlder();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('exits 1 from --check on a dirty tree and writes nothing', async () => {
      // ARRANGE
      makeOlder();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('the docs check the drive skill extends', () => {
    it('ships check:docs with the learnings check the drive setup appends, so update keeps it', async () => {
      // ARRANGE
      const learnings =
        'hancrafted markdown check --root docs/agents/skill-home/learnings/drive ' +
        '--config .agents/skills/learnings/markdown-harness.config.yaml && ' +
        'node .agents/skills/learnings/scripts/learnings.ts check';
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      const scripts = (JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> }).scripts;
      expect(scripts['check:docs'].endsWith(` && ${learnings}`)).toBe(true);
      expect(outcome.code).toBe(0);
    });
  });

  describe('seeds', () => {
    it('shows an unedited seed with a changed template as an offer with its diff, and exits 0 on update and --check', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe(0);
      expect(checked.out).toContain(SEED_OFFER);
      expect(updated.code).toBe(0);
      expect(updated.out).toContain(OLDER_SEED_LINE);
      expect(updated.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('writes the offered seed only under --force', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const shipped = read(current, SEED_FILE);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, SEED_FILE)).toBe(shipped);
    });

    it('creates a seed that is missing and was never recorded', async () => {
      // ARRANGE
      rmSync(join(cwd, '.nvmrc'));
      recordAs(cwd, { kind: 'file', path: relPath('.nvmrc') }, undefined);
      commitAll(cwd);
      const shipped = '24\n';
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, '.nvmrc')).toBe(shipped);
    });
  });

  describe('a seeded skills-lock.json whose curated entry the user edited', () => {
    const editEntry = (): void => {
      useCopyOf(olderLock);
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      lock.skills['ask-matt'].ref = 'mine';
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd);
    };

    it('offers the changed seed with a diff of the whole file that leaves the edited entry alone', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "version": 1,');
      expect(outcome.out).toContain('    +  "version": 2,');
      expect(outcome.out).toMatch(/^ {7}"skills": \{$/m);
      expect(outcome.out).not.toContain('"ref": "mine"');
    });

    it('keeps the edited entry when --force takes the seed', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        version: number;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe(0);
      expect(lock.version).toBe(2);
      expect(lock.skills['ask-matt'].ref).toBe('mine');
    });

    it('keeps a curated entry the user deleted out when --force takes the seed', async () => {
      // ARRANGE
      const removed = 'ask-matt';
      useCopyOf(olderLock);
      const before = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      delete before.skills[removed];
      write(cwd, 'skills-lock.json', `${JSON.stringify(before, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { version: number; skills: Record<string, unknown> };
      expect(outcome.code).toBe(0);
      expect(lock.version).toBe(2);
      expect(Object.keys(lock.skills)).not.toContain(removed);
    });
  });

  describe('--keep', () => {
    it('keeps an edited tool file from then on, and --force=<path> takes it back', async () => {
      // ARRANGE
      const edited = '{}\n';
      const keptLine = 'kept file:.oxlintrc.json';
      write(cwd, OXLINT, edited);
      commitAll(cwd);
      // ACT
      const keeping = await runUpdate(cwd, [`--keep=${OXLINT}`]);
      commitAll(cwd);
      const later = await runUpdate(cwd);
      const forced = await runUpdate(cwd, [`--force=${OXLINT}`]);
      // ASSERT
      expect(keeping.code).toBe(0);
      expect(later.code).toBe(0);
      expect(later.out).toContain(keptLine);
      expect(later.writes).toEqual([]);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
      expect(forced.code).toBe(0);
    });
  });

  describe('union and link parts', () => {
    const IGNORED = 'coverage/';

    const dropLine = (line: string): void => {
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd);
    };

    it('leaves out a line of .gitignore the user removed and lists it as kept removed', async () => {
      // ARRANGE
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(outcome.out).toContain('update: already at 9.9.9');
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('reads union lines from the init commit when the manifest records none', async () => {
      // ARRANGE
      const path = join(cwd, '.hancrafted/manifest.json');
      const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
      const owned = Object.entries(manifest.parts).filter(([, recorded]) => recorded.policy !== 'union');
      writeFileSync(path, serializeManifest({ ...manifest, parts: Object.fromEntries(owned) }));
      commitAll(cwd, 'a manifest from before union records');
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('adds back a removed line under --force=.gitignore', async () => {
      // ARRANGE
      dropLine(IGNORED);
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.gitignore']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('adds a line the tool never wrote before', async () => {
      // ARRANGE
      recordAs(cwd, { kind: 'line', path: relPath('.gitignore'), line: IGNORED }, undefined);
      dropLine(IGNORED);
      const created = `create line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(created);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('leaves out an allow-list entry the user removed from .claude/settings.json', async () => {
      // ARRANGE
      const settings = JSON.parse(read(cwd, '.claude/settings.json')) as { permissions: { allow: string[] } };
      const [removed, ...rest] = settings.permissions.allow;
      settings.permissions.allow = rest;
      write(cwd, '.claude/settings.json', `${JSON.stringify(settings, null, 2)}\n`);
      commitAll(cwd);
      const item = {
        kind: 'jsonItem',
        path: relPath('.claude/settings.json'),
        pointer: '/permissions/allow',
        item: removed,
      };
      const kept = `kept removed ${partKey(item as Locator)}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.claude/settings.json')).not.toContain(JSON.stringify(removed));
    });

    it('creates a rules link the user deleted and committed only under --force', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      commitAll(cwd);
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(forced.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });

  describe('a repo made before per-skill markdown configs', () => {
    const SKILL_CONFIG_FILE = 'skills/example/markdown-harness.config.yaml';
    const SKILL_CONFIG_LOCATOR: Locator = { kind: 'file', path: relPath(SKILL_CONFIG_FILE) };

    it('does not record the per-skill config in the manifest init writes', () => {
      // ARRANGE
      const manifest = parseManifest(read(current, '.hancrafted/manifest.json'), VERSION);
      // ACT
      const recorded = Object.keys(manifest.parts);
      // ASSERT
      expect(recorded).not.toContain(partKey(SKILL_CONFIG_LOCATOR));
    });

    it('does not create the config next to the old SKILL.md, and check:docs stays green', async () => {
      // ARRANGE
      rmSync(join(cwd, SKILL_CONFIG_FILE));
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'pre-U6b');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills/example'))).toEqual(['SKILL.md']);
    });

    it('leaves no orphan config in a renamed example folder', async () => {
      // ARRANGE
      rmSync(join(cwd, 'skills/example'), { recursive: true });
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'example removed');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills')).includes('example')).toBe(false);
    });
  });

  describe('a repo made before the manifest', () => {
    const legacy = (): void => {
      useCopyOf(olderBoth);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      const config = relPath('harness.config.json');
      const without = ['integrations', 'oxlintRules', 'huskyHooks'].reduce<string | undefined>(
        (text, key) => inject({ kind: 'json', path: config, pointer: `/${key}` }, text, undefined),
        read(cwd, config),
      );
      write(cwd, config, without ?? '');
      git(cwd, 'add', '-A');
      git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
    };

    it('replaces an unedited older file, infers the setup choices and records the manifest', async () => {
      // ARRANGE
      legacy();
      const wanted = JSON.parse(read(current, 'harness.config.json')) as Record<string, unknown>;
      const lines = [
        GRADER_REPLACE,
        SEED_OFFER,
        'bootstrap: no .hancrafted/manifest.json',
        'record .hancrafted/manifest.json',
      ];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      for (const line of lines) expect(outcome.out).toContain(line);
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      for (const key of ['integrations', 'oxlintRules', 'huskyHooks']) expect(config[key]).toEqual(wanted[key]);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
      const recorded = (folder: string): string[] =>
        Object.entries(parseManifest(read(folder, '.hancrafted/manifest.json'), VERSION).parts)
          .filter(([key]) => !key.startsWith('skill:') && key !== `file:${SEED_FILE}`)
          .map(([key, entry]) => `${key} ${JSON.stringify(entry)}`);
      expect(recorded(cwd)).toEqual(recorded(current));
    });

    it('leaves an integration and a hook the tree never had out of the inferred choices', async () => {
      // ARRANGE
      legacy();
      rmSync(join(cwd, '.github'), { recursive: true });
      rmSync(join(cwd, '.husky/pre-push'));
      commitAll(cwd, 'drop ci and the push hook');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      expect(outcome.out).not.toMatch(/inferred integrations: .*github-ci/);
      expect(outcome.out).toContain('inferred huskyHooks: pre-commit\n');
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(config.integrations).not.toContain('github-ci');
      expect(readdirSync(cwd)).not.toContain('.github');
    });

    it('reads a union line that was in the init commit and is gone now as removed by the user', async () => {
      // ARRANGE
      legacy();
      const line = 'coverage/';
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd, 'drop a line');
      const kept = `kept removed line:.gitignore#${line}`;
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(line);
    });

    it('writes nothing on the second run', async () => {
      // ARRANGE
      legacy();
      await runUpdate(cwd);
      commitAll(cwd, 'update');
      // ACT
      const second = await runUpdate(cwd);
      // ASSERT
      expect(second.code).toBe(0);
      expect(second.out).toMatch(/already at 9\.9\.9/);
      expect(second.writes).toEqual([]);
    });

    it('refuses a file the user edited after init and changes nothing', async () => {
      // ARRANGE
      legacy();
      write(cwd, OXLINT, `${read(cwd, OXLINT)}\n`.replace('{', '{ "x": 1,'));
      commitAll(cwd, 'user edit');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict edited file:${OXLINT}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('takes the init commit as the base, not a later one', async () => {
      // ARRANGE
      legacy();
      write(cwd, GRADER_FILE, `${read(cwd, GRADER_FILE)}export const edited = 1;\n`);
      write(cwd, 'harness.config.json', `${read(cwd, 'harness.config.json').replace('{', '{\n  "note": 1,')}`);
      commitAll(cwd, 'user edit');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict edited file:${GRADER_FILE}`);
    });

    it('does not trust the text of a file the user added by hand after init', async () => {
      // ARRANGE
      useCopyOf(withoutGrader);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      write(cwd, GRADER_FILE, 'export const byHand = 1;\n');
      commitAll(cwd, 'a hand fix');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('reads every differing tool file as unknown when there is no git history', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      rmSync(join(cwd, '.git'), { recursive: true });
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(outcome.out).not.toContain(GRADER_REPLACE);
    });
  });

  describe('setup choices', () => {
    it('retires the files of an integration the user dropped from harness.config.json', async () => {
      // ARRANGE
      const workflow = '.github/workflows/security.yml';
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => id !== 'trivy');
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[workflow]).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('a tool file the user edited', () => {
    it('refuses with every file untouched, prints the diff, and refuses the same way again', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      const before = snapshot(cwd);
      const conflict = 'conflict edited file:.oxlintrc.json';
      // ACT
      const first = await runUpdate(cwd, [], { version: NEXT });
      const second = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(first.code).toBe(1);
      expect(first.out).toContain(conflict);
      expect(first.out).toContain('+++');
      expect(snapshot(cwd)).toEqual(before);
      expect(second.code).toBe(1);
      expect(second.out).toBe(first.out);
      expect(first.writes).toEqual([]);
    });

    it('applies none of the safe changes beside the conflict', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(outcome.code).toBe(1);
      expect(snapshot(cwd)).toEqual(before);
      expect(read(cwd, GRADER_FILE)).toContain(OLDER_GRADER_LINE.slice(1));
    });

    it('stays refused for a path --force=<path> does not name', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      write(cwd, GRADER_FILE, 'mine\n');
      commitAll(cwd);
      const unnamed = `conflict edited file:${GRADER_FILE}`;
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${OXLINT}`]);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(unnamed);
      expect(outcome.writes).toEqual([]);
    });

    it('replaces it under --force', async () => {
      // ARRANGE
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('a seed the user edited', () => {
    it('is never written, not even under --force', async () => {
      // ARRANGE
      useCopyOf(olderSeed);
      const edited = `${read(cwd, SEED_FILE)}declare const mine: 2;\n`;
      write(cwd, SEED_FILE, edited);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, SEED_FILE)).toBe(edited);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a tool file the user deleted', () => {
    it('is a conflict until --force names it', async () => {
      // ARRANGE
      rmSync(join(cwd, OXLINT));
      commitAll(cwd);
      const conflict = 'conflict deleted file:.oxlintrc.json';
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe(0);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('a retired tool file the user edited', () => {
    it('is a conflict, and --force deletes it', async () => {
      // ARRANGE
      write(cwd, 'legacy/old.txt', 'mine\n');
      recordAs(cwd, { kind: 'file', path: relPath('legacy/old.txt') }, 'retired file\n');
      commitAll(cwd);
      const conflict = 'conflict edited file:legacy/old.txt';
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(refused.out).toContain(conflict);
      expect(forced.code).toBe(0);
      expect(snapshot(cwd)['legacy/old.txt']).toBeUndefined();
    });
  });

  describe('a link the user replaced by a file', () => {
    it('is a conflict and is left alone', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      const conflict = `conflict edited link:${link}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
      expect(read(cwd, link)).toBe('a real file\n');
    });

    it('is replaced by the link under --force=<path>', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });

  describe('a dirty tree', () => {
    it('refuses to write and changes nothing', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      const message = /uncommitted changes/;
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.err).toMatch(message);
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a stopped run', () => {
    it('is put back by an interrupt after the file writes, and the rerun converges', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      // ACT
      const stopped = await runUpdate(cwd, ['--force'], { version: NEXT, onWrite: stopOnFirstWrite });
      const restored = snapshot(cwd);
      const rerun = await runUpdate(cwd, ['--force'], { version: NEXT });
      commitAll(cwd);
      const again = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(stopped.code).toBe(130);
      expect(restored).toEqual(before);
      expect(status()).toBe('');
      expect(rerun.code).toBe(0);
      expect(again.writes).toEqual([]);
    });

    it.each([
      ['SIGINT', 130],
      ['SIGTERM', 143],
    ] as const)('is put back by a real %s that lands during the writes, with exit %i', (signal, exit) => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const message = `update: stopped by ${signal}. The project is back as it was before update.`;
      // ACT
      const outcome = updateSignalledAtFirstWrite(cwd, signal);
      // ASSERT
      expect(outcome.err).toContain(message);
      expect(outcome.code).toBe(exit);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes the manifest last, so a run killed before it reads its files as in sync next time', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes.length).toBeGreaterThan(1);
      expect(outcome.writes.at(-1)).toBe(manifest);
      expect(outcome.writes.filter((path) => path === manifest)).toHaveLength(1);
    });

    it('is put back when the manifest cannot be written, with exit 3', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      let refused = false;
      const refuseManifest = (path: string): boolean => {
        const first = path.endsWith('.hancrafted/manifest.json') && !refused;
        refused = refused || first;
        return first;
      };
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuseManifest });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });
  });

  describe('a signal that lands with a write failure', () => {
    it('stays a stop with the write cause named, and puts the project back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      const refuseManifest = (path: string): boolean => path.endsWith('.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], {
        version: NEXT,
        onWrite: stopOnFirstWrite,
        failWrite: refuseManifest,
      });
      // ASSERT
      expect(outcome.code).toBe(130);
      expect(outcome.err).toMatch(/stopped by SIGINT; disk refused .*manifest\.json\./);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a stopped run whose put-back meets a read-only folder', () => {
    const refuseManifestOnce = (): ((path: string) => boolean) => {
      let refused = false;
      return (path) => {
        const first = path.endsWith('.hancrafted/manifest.json') && !refused;
        refused = refused || first;
        return first;
      };
    };

    it('skips the files whose bytes never changed, so a read-only folder does not stop the put-back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      const folder = join(cwd, '.hancrafted');
      chmodSync(folder, 0o555);
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT }).finally(() => chmodSync(folder, 0o755));
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain('The project is back as it was before update.');
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('writes back no file whose bytes the run never changed', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const manifest = join(cwd, '.hancrafted/manifest.json');
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuseManifestOnce() });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.writes).not.toContain(manifest);
      expect(status()).toBe('');
    });

    it('goes on past a file it cannot write back, and git puts that file back', async () => {
      // ARRANGE
      useCopyOf(olderBoth);
      const before = snapshot(cwd);
      let configWrites = 0;
      const refuseManifest = refuseManifestOnce();
      const refuse = (path: string): boolean => {
        if (path.endsWith('/harness.config.json')) configWrites += 1;
        return refuseManifest(path) || (path.endsWith('/harness.config.json') && configWrites > 1);
      };
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { version: NEXT, failWrite: refuse });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(snapshot(cwd)).toEqual(before);
      expect(status()).toBe('');
    });

    it('names each path it could not put back', async () => {
      // ARRANGE
      useCopyOf(withoutGrader);
      const stuck = (path: string): boolean => path.endsWith('/graders') || path.endsWith(`/${GRADER_FILE}`);
      // ACT
      const outcome = await runUpdate(cwd, [], { failWrite: refuseManifestOnce(), failRemove: stuck });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain('Putting the project back failed too');
      expect(outcome.err).toContain(GRADER_FILE);
    });
  });

  describe('a repo update cannot read', () => {
    it('exits 2 when harness.config.json is missing and points to init', async () => {
      // ARRANGE
      rmSync(join(cwd, 'harness.config.json'));
      const pointer = /hancrafted init/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(pointer);
    });

    it('exits 2 when the manifest was written by a newer hancrafted', async () => {
      // ARRANGE
      const manifest = read(cwd, '.hancrafted/manifest.json').replace('"writer": "9.9.9"', '"writer": "99.0.0"');
      write(cwd, '.hancrafted/manifest.json', manifest);
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });
  });
});

describe('edge cases', () => {
  describe('the command line', () => {
    it('prints help and exits 0', async () => {
      // ARRANGE
      const usage = 'usage: hancrafted update';
      // ACT
      const outcome = await runUpdate(cwd, ['--help']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(usage);
    });

    it.each([['--nope'], ['--check', '--keep=.oxlintrc.json'], ['--check', '--force'], ['--keep'], ['--force=']])(
      'exits 2 on %s',
      async (...argv) => {
        // ARRANGE
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe(2);
        expect(snapshot(cwd)).toEqual(before);
      },
    );

    it('warns when --force names a path update does not ship, and goes on', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${path}`]);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.err).toBe(`update: warning: --force names ${path}, which update does not ship\n`);
    });

    it('exits 2 when --keep names a path that is not a tool part', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--keep=${path}`]);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toContain(path);
    });
  });

  describe('a link git checked out as a file', () => {
    it('reads a file holding the link target as the link, as git writes it with core.symlinks=false', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = readlinkSync(join(cwd, link));
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), target);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(link);
    });
  });

  describe('a rules link whose ADR is itself a link', () => {
    it('reads the rules link by its own target, so it stays in sync', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const adr = join(cwd, link, '..', readlinkSync(join(cwd, link)));
      writeFileSync(join(cwd, 'adr-elsewhere.md'), readFileSync(adr, 'utf8'));
      rmSync(adr);
      symlinkSync(join(cwd, 'adr-elsewhere.md'), adr);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(`link:${link}`);
    });
  });

  describe('a link the user pointed elsewhere', () => {
    it('is a conflict, not a replace', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      symlinkSync('../../README-elsewhere.md', join(cwd, link));
      writeFileSync(join(cwd, 'README-elsewhere.md'), 'x\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(readFileSync(join(cwd, 'README-elsewhere.md'), 'utf8')).toBe('x\n');
    });
  });
});
