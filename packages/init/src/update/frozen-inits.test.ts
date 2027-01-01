import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';
import { createUpdateCommand } from '../index.ts';
import { MANIFEST_PATH, parseManifest } from './manifest.pure.ts';

interface Frozen {
  readonly made: string;
  readonly files: Readonly<Record<string, string>>;
  readonly links: Readonly<Record<string, string>>;
}

const FIXTURES = join(sourceTreeRoot(), 'packages/init/fixtures/inits');

const NEWER_BINARY = '9.9.9';

const SILENT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const frozenInits = readdirSync(FIXTURES)
  .filter((name) => name.endsWith('.json'))
  .toSorted()
  .map((name) => [name, JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as Frozen] as const);

const root = realpathSync(mkdtempSync(join(tmpdir(), 'frozen-inits-')));

afterAll(() => rmSync(root, { recursive: true, force: true }));

const cleanEnvironment = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && !entry[0].startsWith('GIT_'),
    ),
  );

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

function materialize(name: string, { files, links }: Frozen): string {
  const cwd = join(root, name);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), text);
  }
  for (const [path, target] of Object.entries(links)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    symlinkSync(target, join(cwd, path));
  }
  git(cwd, 'init', '--quiet', '-b', 'main');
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
    '-qm',
    'init',
  );
  return cwd;
}

async function check(cwd: string): Promise<{ code: Outcome; out: string; foreign: ProcessRequest[] }> {
  const real = nodePorts(treeAssets(sourceTreeRoot()));
  const foreign: ProcessRequest[] = [];
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    foreign.push(request);
    return SILENT;
  };
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const ports = { ...real, proc: { ...real.proc, run } };
  const code = await createUpdateCommand(ports, { version: NEWER_BINARY }).run(['--check'], io, cwd as AbsolutePath);
  return { code, out, foreign };
}

describe('success cases', () => {
  describe('a project a frozen init made', () => {
    it.each(frozenInits)('%s is checked by the current binary with no conflict', async (name, frozen) => {
      // ARRANGE
      const cwd = materialize(name, frozen);
      const drift = ['succeeded', 'answeredNo'];
      // ACT
      const outcome = await check(cwd);
      // ASSERT
      expect(outcome.out).not.toMatch(/^conflict /m);
      expect(outcome.out).toMatch(/^update: /m);
      expect(drift).toContain(outcome.code);
    });
  });
});

describe('failure cases', () => {
  describe('a project a frozen init made', () => {
    it.each(frozenInits)('%s runs nothing under --check', async (name, frozen) => {
      // ARRANGE
      const cwd = materialize(`${name}-quiet`, frozen);
      const none: ProcessRequest[] = [];
      // ACT
      const outcome = await check(cwd);
      // ASSERT
      expect(outcome.foreign).toEqual(none);
    });
  });
});

describe('edge cases', () => {
  describe('the frozen inits', () => {
    it('include the first init that wrote a manifest, whose blocks carry no comment style', () => {
      // ARRANGE
      const first = frozenInits.find(([name]) => name.startsWith('first-manifest-'));
      // ACT
      const manifest = parseManifest(first?.[1].files[MANIFEST_PATH] ?? '', NEWER_BINARY);
      // ASSERT
      expect(Object.values(manifest.parts).some((recorded) => 'comment' in recorded)).toBe(false);
    });
  });
});
