export interface LockEntry {
  source: string;
  ref?: string;
  commit: string;
  sourceType: string;
  skillPath: string;
  computedHash: string;
}

export interface SkillsLock {
  version: 2;
  skills: Record<string, LockEntry>;
}

export interface CuratedSource {
  source: string;
  skills: string[];
}

export const SKILLS_CLI = 'skills@1.9.1';

const COMMIT = /^[0-9a-f]{40}$/;

export function parseSkillsLock(text: string): SkillsLock {
  return JSON.parse(text) as SkillsLock;
}

export function formatLock(lock: SkillsLock): string {
  const skills = Object.fromEntries(Object.entries(lock.skills).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ version: lock.version, skills }, null, 2)}\n`;
}

function entryProblems(name: string, entry: LockEntry, source: string | undefined): string[] {
  const problems: string[] = [];
  if (!COMMIT.test(entry.commit ?? '')) problems.push(`${name}: no pinned commit`);
  if (entry.skillPath.split('/').includes('in-progress')) problems.push(`${name}: in-progress skill`);
  if (source === undefined) problems.push(`${name}: not in the curated set`);
  else if (source !== entry.source) problems.push(`${name}: source ${entry.source} is not curated`);
  return problems;
}

export function lockProblems(lock: SkillsLock, curated: readonly CuratedSource[]): string[] {
  const expected = new Map(curated.flatMap(({ source, skills }) => skills.map((name) => [name, source] as const)));
  const problems = Object.entries(lock.skills).flatMap(([name, entry]) =>
    entryProblems(name, entry, expected.get(name)),
  );
  for (const name of expected.keys()) if (!(name in lock.skills)) problems.push(`${name}: missing from the lock`);
  return problems;
}
