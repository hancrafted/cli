import { dirname, isAbsolute, join, relative } from 'node:path';

import type { AbsolutePath, Fs, Hash, ProcessRequest } from '@hancrafted/kernel';

interface LockEntry {
  readonly source?: string;
  readonly ref?: string;
  readonly commit?: string;
  readonly sourceType?: string;
  readonly computedHash?: string;
}

interface SkillsLock {
  readonly version?: unknown;
  readonly skills?: Record<string, LockEntry>;
}

interface Installer {
  readonly fs: Fs;
  readonly hash: Hash;
  readonly cwd: AbsolutePath;
}

const CANONICAL_FOLDER = '.agents/skills';

const AGENT_FOLDER = '.claude/skills';

const UNHASHED_NAMES: ReadonlySet<string> = new Set(['metadata.json']);

const UNHASHED_FOLDERS: ReadonlySet<string> = new Set(['.git', '__pycache__', '__pypackages__']);

type HashedFile = readonly [path: string, bytes: Buffer];

const foldCrlf = (bytes: Buffer): Buffer =>
  bytes.includes(0) ? bytes : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');

function folderHash(files: readonly HashedFile[], hash: Hash): string {
  const sorted = files
    .map(([path, bytes]) => [Buffer.from(path.split('\\').join('/')), foldCrlf(bytes)] as const)
    .sort(([left], [right]) => Buffer.compare(left, right));
  const nul = Buffer.from([0]);
  return hash.sha256(
    Buffer.concat(sorted.flatMap(([path, body]) => [path, nul, Buffer.from(String(body.length)), nul, body])),
  );
}

interface Walk {
  readonly fs: Fs;
  readonly root: AbsolutePath;
  readonly realRoot: string;
}

const within = (root: string, target: string): boolean => target === root || target.startsWith(`${root}/`);

function kindIn({ fs, realRoot }: Walk, path: AbsolutePath, kind: string): string | undefined {
  if (kind !== 'symlink') return kind;
  const target = fs.realPath(path);
  return target !== undefined && within(realRoot, target) ? fs.kindOf(path, true) : undefined;
}

function hashedFiles(walk: Walk, folder: AbsolutePath, ancestors: readonly string[]): HashedFile[] {
  const real = walk.fs.realPath(folder) ?? folder;
  if (ancestors.includes(real)) return [];
  return (walk.fs.list(folder) ?? []).flatMap(({ name, kind: listed }): HashedFile[] => {
    const path = join(folder, name) as AbsolutePath;
    const kind = UNHASHED_NAMES.has(name) ? undefined : kindIn(walk, path, listed);
    if (kind === 'directory') return UNHASHED_FOLDERS.has(name) ? [] : hashedFiles(walk, path, [...ancestors, real]);
    const bytes = kind === 'file' ? walk.fs.readBytes(path) : undefined;
    return bytes === undefined ? [] : [[relative(walk.root, path), Buffer.from(bytes)]];
  });
}

export const fakeSkillText = (name: string, entry: LockEntry): string =>
  `# ${name}\n\nInstalled from ${entry.source ?? 'nowhere'} at ${entry.commit ?? entry.ref ?? 'no ref'}.\n`;

export const fakeSkillHash = (name: string, entry: LockEntry, hash: Hash): string =>
  folderHash([['SKILL.md', Buffer.from(fakeSkillText(name, entry))]], hash);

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

const sanitizeName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .substring(0, 255) || 'unnamed-skill';

const canonicalOf = ({ cwd }: Installer, name: string): AbsolutePath =>
  join(cwd, CANONICAL_FOLDER, sanitizeName(name)) as AbsolutePath;

const agentOf = ({ cwd }: Installer, name: string): AbsolutePath =>
  join(cwd, AGENT_FOLDER, sanitizeName(name)) as AbsolutePath;

function tracked({ fs, hash }: Installer, folder: AbsolutePath, entry: LockEntry): boolean {
  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) === undefined || !entry.computedHash) return false;
  const walk = { fs, root: folder, realRoot: fs.realPath(folder) ?? folder };
  return folderHash(hashedFiles(walk, folder, []), hash) === entry.computedHash;
}

function createSymlink({ fs }: Installer, target: AbsolutePath, link: AbsolutePath): void {
  const real = fs.realPath(link);
  if (real !== undefined && real === fs.realPath(target)) return;
  fs.remove(link);
  fs.makeDirectory(dirname(link) as AbsolutePath, false);
  fs.link(relative(dirname(link), target), link);
}

function restore(installer: Installer, name: string, entry: LockEntry): void {
  const canonical = canonicalOf(installer, name);
  installer.fs.remove(canonical);
  installer.fs.makeDirectory(canonical, false);
  installer.fs.write(join(canonical, 'SKILL.md') as AbsolutePath, fakeSkillText(name, entry));
  createSymlink(installer, canonical, agentOf(installer, name));
}

function linkInstalled(installer: Installer, name: string): void {
  const agent = agentOf(installer, name);
  if (installer.fs.kindOf(agent, true) === undefined) createSymlink(installer, canonicalOf(installer, name), agent);
}

function installFromLock(installer: Installer, skills: Record<string, LockEntry>): Record<string, LockEntry> {
  return Object.fromEntries(
    Object.entries(skills).map(([name, entry]) => {
      if (entry.sourceType === 'node_modules') return [name, entry];
      if (tracked(installer, canonicalOf(installer, name), entry)) {
        linkInstalled(installer, name);
        return [name, entry];
      }
      restore(installer, name, entry);
      return [name, { ...entry, computedHash: fakeSkillHash(name, entry, installer.hash) }];
    }),
  );
}

function foreign({ fs }: Installer, destination: AbsolutePath, canonical: AbsolutePath): boolean {
  const text = fs.kindOf(destination, false) === 'symlink' ? fs.readLink(destination) : undefined;
  if (text === undefined) return false;
  const target = isAbsolute(text) ? text : join(dirname(destination), text);
  return !target.split('/').includes('node_modules') && target !== canonical;
}

function synced(installer: Installer, name: string, entry: LockEntry): boolean {
  const canonical = canonicalOf(installer, name);
  const source = join(installer.cwd, 'node_modules', entry.source ?? '') as AbsolutePath;
  if (installer.fs.kindOf(source, true) === 'directory') {
    createSymlink(installer, source, canonical);
    createSymlink(installer, canonical, agentOf(installer, name));
    return true;
  }
  for (const destination of [canonical, agentOf(installer, name)]) {
    if (!foreign(installer, destination, canonical)) installer.fs.remove(destination);
  }
  return false;
}

function syncFromNodeModules(installer: Installer, skills: Record<string, LockEntry>): Record<string, LockEntry> {
  return Object.fromEntries(
    Object.entries(skills).filter(
      ([name, entry]) => entry.sourceType !== 'node_modules' || synced(installer, name, entry),
    ),
  );
}

function legacyEntry(fs: Fs, folder: AbsolutePath, { name, kind }: { name: string; kind: string }) {
  const path = join(folder, name) as AbsolutePath;
  if (kind === 'directory' && name !== '.git' && name !== 'node_modules') {
    return legacyFiles(fs, path)?.map(([inner, bytes]): HashedFile => [`${name}/${inner}`, bytes]);
  }
  if (kind !== 'file') return [];
  const bytes = fs.readBytes(path);
  return bytes === undefined ? undefined : [[name, Buffer.from(bytes)] as const];
}

function legacyFiles(fs: Fs, folder: AbsolutePath): HashedFile[] | undefined {
  const found = fs.list(folder)?.map((listed) => legacyEntry(fs, folder, listed));
  return found === undefined || found.includes(undefined) ? undefined : found.flatMap((files) => files ?? []);
}

function legacyHash(files: readonly HashedFile[], hash: Hash): string {
  const sorted = files.toSorted(([left], [right]) => left.localeCompare(right));
  return hash.sha256(Buffer.concat(sorted.flatMap(([path, bytes]) => [Buffer.from(path), bytes])));
}

function migrateComputedHash(installer: Installer, name: string, entry: LockEntry): LockEntry {
  const { fs, hash } = installer;
  const folder = canonicalOf(installer, name);
  const present = fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) !== undefined;
  const files = present && entry.computedHash ? legacyFiles(fs, folder) : undefined;
  if (files === undefined || legacyHash(files, hash) !== entry.computedHash) return { ...entry, computedHash: '' };
  const walk = { fs, root: folder, realRoot: fs.realPath(folder) ?? folder };
  return { ...entry, computedHash: folderHash(hashedFiles(walk, folder, []), hash) };
}

function readLocalLock(installer: Installer, lock: SkillsLock): Record<string, LockEntry> {
  const skills = lock.skills ?? {};
  if (lock.version === 2) return skills;
  if (lock.version !== 1) {
    throw new Error(`the fake skills installer reads a version 1 or 2 lock, not ${String(lock.version)}`);
  }
  return Object.fromEntries(
    Object.entries(skills).map(([name, entry]) => [name, migrateComputedHash(installer, name, entry)]),
  );
}

export function installSkills(tools: Omit<Installer, 'cwd'>, { cwd }: ProcessRequest): void {
  const installer = { ...tools, cwd };
  const path = join(cwd, 'skills-lock.json') as AbsolutePath;
  const read = tools.fs.read(path);
  const lock = (read.kind === 'text' ? JSON.parse(read.text) : {}) as SkillsLock;
  const installed = installFromLock(installer, readLocalLock(installer, lock));
  const next = { ...lock, version: 2, skills: syncFromNodeModules(installer, installed) };
  if (JSON.stringify(next) !== JSON.stringify(lock)) tools.fs.write(path, `${JSON.stringify(next, null, 2)}\n`);
}
