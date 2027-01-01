import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { canonical } from '../canonical.pure.ts';
import { relPath } from '../locator.pure.ts';
import { GRADER_ASSET, legacyHash, OLDER_BOTH, OLDER_PACK, OLDER_SEED } from './older-binaries.impure.ts';
import { commitAll, git, read, write } from './project-files.impure.ts';
import { digestOf, rewriteManifest } from './recorded-parts.impure.ts';
import { assetsWithout } from './shipped-assets.impure.ts';
import { drive } from './update-run.impure.ts';
import type { Behaviour } from './update-run.types.ts';

export function makeTemplate(root: string, name: string, behaviour: Behaviour = {}): Promise<string> {
  const cwd = join(root, name);
  mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '--quiet', '-b', 'main');
  return drive({ command: 'init', cwd, argv: ['--yes'] }, behaviour).then(({ code, err }) => {
    if (code !== 'succeeded') throw new Error(`init exited ${code}: ${err}`);
    commitAll(cwd, 'init');
    return cwd;
  });
}

async function olderLockTemplate(root: string): Promise<string> {
  const cwd = await makeTemplate(root, 'older-lock');
  const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { computedHash: string }> };
  for (const [name, entry] of Object.entries(lock.skills)) {
    entry.computedHash = legacyHash(join(cwd, '.agents/skills', name));
  }
  const text = `${JSON.stringify({ ...lock, version: 1 }, null, 2)}\n`;
  const names = Object.keys(lock.skills);
  const nested = names.map((name) => ({ kind: 'skill' as const, name }));
  write(cwd, 'skills-lock.json', text);
  rewriteManifest(cwd, (parts) => {
    for (const name of names) {
      parts[`skill:${name}`] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills[name])) };
    }
    parts['file:skills-lock.json'] = {
      policy: 'seed',
      digest: digestOf(canonical({ kind: 'file', path: relPath('skills-lock.json'), nested }, text)),
    };
  });
  commitAll(cwd, 'a version 1 lock an older binary seeded');
  return cwd;
}

const OLDER_TEMPLATES = {
  olderBoth: (root: string) => makeTemplate(root, 'older-both', { assets: OLDER_BOTH }),
  olderSeed: (root: string) => makeTemplate(root, 'older-seed', { assets: OLDER_SEED }),
  olderPack: (root: string) => makeTemplate(root, 'older-pack', { assets: OLDER_PACK }),
  withoutGrader: (root: string) => makeTemplate(root, 'without-grader', { assets: assetsWithout(GRADER_ASSET) }),
  olderLock: olderLockTemplate,
};

type OlderTemplate = keyof typeof OLDER_TEMPLATES;

export let root: string;
export let current: string;
export let cwd: string;
export let counter = 0;

const templates = new Map<OlderTemplate | 'current', string>();

function nextCase(): string {
  counter += 1;
  return join(root, `case-${counter}`);
}

export function useCopyOf(name: OlderTemplate | 'current'): void {
  const template = templates.get(name);
  if (template === undefined) throw new Error(`startEachTestFromCurrent does not name the template ${name}`);
  cwd = nextCase();
  cpSync(template, cwd, { recursive: true, verbatimSymlinks: true });
}

export function useEmptyRepository(): void {
  cwd = nextCase();
  mkdirSync(cwd, { recursive: true });
  git(cwd, 'init', '--quiet', '-b', 'main');
}

export function startEachTestFromCurrent(...older: OlderTemplate[]): void {
  beforeAll(async () => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'update-')));
    current = await makeTemplate(root, 'current');
    templates.set('current', current);
    for (const name of older) templates.set(name, await OLDER_TEMPLATES[name](root));
  }, 240_000);

  afterAll(() => rmSync(root, { recursive: true, force: true }), 120_000);

  beforeEach(() => useCopyOf('current'));
}

export const status = (): string => git(cwd, 'status', '--porcelain');
