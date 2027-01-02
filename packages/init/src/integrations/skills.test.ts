import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Facts } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { GREENFIELD, recordingPorts, runHarness } from '../testing.ts';
import type { LockEntry, SkillsLock } from './skills-lock.types.ts';

const parseSkillsLock = (text: string): SkillsLock => JSON.parse(text) as SkillsLock;

interface CuratedSource {
  source: string;
  skills: string[];
}

const COMMIT = /^[0-9a-f]{40}$/;

interface PackageJson {
  readonly scripts: Record<string, string>;
}

const HANCRAFTED = ['commit', 'to-review', 'cleanup', 'drive', 'learnings'];

const MATT_POCOCK = [
  'ask-matt',
  'code-review',
  'codebase-design',
  'diagnosing-bugs',
  'domain-modeling',
  'grill-me',
  'grill-with-docs',
  'grilling',
  'handoff',
  'implement',
  'implement-spec',
  'improve-codebase-architecture',
  'pr',
  'prototype',
  'research',
  'retro',
  'tdd',
  'teach',
  'to-questionnaire',
  'to-spec',
  'to-tickets',
  'triage',
  'wait-what',
  'wayfinder',
  'wizard',
  'writing-for-agents',
];

const CURATED: CuratedSource[] = [
  { source: 'hancrafted/skills', skills: HANCRAFTED },
  { source: 'hancrafted/markdown-harness', skills: ['markdown-harness'] },
  { source: 'mattpocock/skills', skills: MATT_POCOCK },
];

function entryProblems(name: string, entry: LockEntry, source: string | undefined): string[] {
  const problems: string[] = [];
  if (!COMMIT.test(entry.commit ?? '')) problems.push(`${name}: no pinned commit`);
  if (entry.skillPath.split('/').includes('in-progress')) problems.push(`${name}: in-progress skill`);
  if (source === undefined) problems.push(`${name}: not in the curated set`);
  else if (source !== entry.source) problems.push(`${name}: source ${entry.source} is not curated`);
  return problems;
}

function lockProblems(lock: SkillsLock, curated: readonly CuratedSource[]): string[] {
  const expected = new Map(curated.flatMap(({ source, skills }) => skills.map((name) => [name, source] as const)));
  const problems = Object.entries(lock.skills).flatMap(([name, entry]) =>
    entryProblems(name, entry, expected.get(name)),
  );
  for (const name of expected.keys()) if (!(name in lock.skills)) problems.push(`${name}: missing from the lock`);
  return problems;
}

const SKILLS: Answers = { integrations: ['husky', 'skills'], husky: { hooks: ['pre-commit', 'pre-push'] } };

const assets = treeAssets(sourceTreeRoot());

let cwd: AbsolutePath;

let calls: string[];

let onRun: (request: ProcessRequest) => void;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-skills-')) as AbsolutePath;
  calls = [];
  onRun = () => undefined;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const ports = () =>
  recordingPorts(nodePorts(assets), [], (request) => {
    calls.push([request.command, ...request.args].join(' '));
    onRun(request);
    return undefined;
  });

const run = (answers: Answers, facts: Facts = GREENFIELD) => runHarness(ports(), answers, { cwd, facts });

const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');

const shippedLock = (): SkillsLock =>
  parseSkillsLock(readFileSync(join(sourceTreeRoot(), 'packages/init/assets/skills-lock.json'), 'utf8'));

describe('success cases', () => {
  describe('shipped skills lock', () => {
    it('pins every curated skill to a commit and lists no in-progress skill', () => {
      // ARRANGE
      const lock = shippedLock();
      // ACT
      const problems = lockProblems(lock, CURATED);
      // ASSERT
      expect(problems).toEqual([]);
      expect(Object.keys(lock.skills)).toEqual(expect.arrayContaining(['commit', 'to-review', 'cleanup', 'drive']));
      expect(Object.keys(lock.skills)).toEqual(expect.arrayContaining(['learnings', 'markdown-harness', 'tdd']));
    });

    it('reports an unpinned, in-progress or uncurated entry', () => {
      // ARRANGE
      const entry = shippedLock().skills.commit;
      const lock: SkillsLock = {
        version: 2,
        skills: {
          commit: { ...entry, commit: '' },
          loop: { ...entry, skillPath: 'skills/in-progress/loop/SKILL.md' },
        },
      };
      // ACT
      const problems = lockProblems(lock, CURATED);
      // ASSERT
      expect(problems).toContain('commit: no pinned commit');
      expect(problems).toContain('loop: in-progress skill');
      expect(problems).toContain('loop: not in the curated set');
      expect(problems).toContain('drive: missing from the lock');
    });
  });

  describe('skills Integration', () => {
    it('writes the lock, ignores local folders and adds yaml', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(parseSkillsLock(read('skills-lock.json')).skills.drive?.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(read('.gitignore')).toContain('.worktrees/');
      expect(read('.gitignore').split('\n')).toContain('/.scratch/');
      expect(calls.find((call) => call.startsWith('npm install'))).toContain(' yaml');
    });

    it('ignores only the root .scratch folder, so a .scratch folder an eval fixture holds stays tracked', async () => {
      // ARRANGE
      const rootOnly = '/.scratch/';
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(read('.gitignore').split('\n')).toContain(rootOnly);
      expect(read('.gitignore').split('\n')).not.toContain('.scratch/');
    });

    it('writes the commit-msg hook the commit skill defines, executable', async () => {
      // ARRANGE
      const lines = [
        '# Managed by the `commit` skill — rewritten by `/commit --setup-husky`.',
        'root=$(git rev-parse --show-toplevel) || exit 1',
        "for gate in '.agents/skills/commit/scripts/commit-msg' 'skills/commit/scripts/commit-msg'; do",
        '    exec sh "$root/$gate" "$1"',
        'exit 1',
      ];
      // ACT
      await run(SKILLS);
      // ASSERT
      const hook = read('.husky/commit-msg');
      for (const line of lines) expect(hook).toContain(line);
      expect(hook.endsWith('exit 1\n')).toBe(true);
      expect(statSync(join(cwd, '.husky/commit-msg')).mode & 0o777).toBe(0o755);
    });
  });

  describe('line endings of restored skills', () => {
    it('converts CRLF files below the folder to LF, in order between the commands', async () => {
      // ARRANGE
      const skill = join(cwd, '.agents/skills/drive/SKILL.md');
      let seenBySetup = '';
      onRun = (request) => {
        if (request.args.includes('experimental_install')) {
          mkdirSync(join(cwd, '.agents/skills/drive'), { recursive: true });
          writeFileSync(skill, '---\r\nname: drive\r\n---\r\nbody\r\n');
        }
        if (request.args.includes('setup')) seenBySetup = readFileSync(skill, 'utf8');
      };
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(seenBySetup).toBe('---\nname: drive\n---\nbody\n');
      expect(readFileSync(skill, 'utf8')).toBe('---\nname: drive\n---\nbody\n');
    });

    it('asks git to check out LF everywhere', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(read('.gitattributes')).toContain('* text=auto eol=lf');
    });
  });
});

describe('failure cases', () => {
  describe('skills Integration', () => {
    it('keeps the drive guard in a managed block of the pre-commit hook and sets no Claude settings', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(read('.husky/pre-commit')).toBe(
        '# harness:begin drive\nhancrafted_status=$?; case $- in *e*) ;; *) [ "$hancrafted_status" -eq 0 ] || exit "$hancrafted_status" ;; esac\nnode .agents/skills/drive/scripts/drive.ts guard || exit $?\n# harness:end drive\n',
      );
      expect(() => read('.claude/settings.json')).toThrow();
    });
  });
});

describe('edge cases', () => {
  describe('line endings of restored skills', () => {
    it('leaves a folder no lock entry names, and a file that is not UTF-8, byte for byte', async () => {
      // ARRANGE
      const mine = join(cwd, '.agents/skills/mine/SKILL.md');
      const latin = join(cwd, '.agents/skills/drive/latin1.txt');
      const latinBytes = Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0d, 0x0a]);
      onRun = (request) => {
        if (!request.args.includes('experimental_install')) return;
        mkdirSync(join(cwd, '.agents/skills/mine'), { recursive: true });
        mkdirSync(join(cwd, '.agents/skills/drive'), { recursive: true });
        writeFileSync(mine, 'mine\r\n');
        writeFileSync(latin, latinBytes);
      };
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(readFileSync(mine, 'utf8')).toBe('mine\r\n');
      expect(readFileSync(latin)).toEqual(latinBytes);
    });
  });

  describe('skills Integration', () => {
    it('leaves the archgate agent type out of the drive setup when archgate is not selected', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(calls).toContain('node .agents/skills/drive/scripts/drive.ts setup --approve-learnings');
    });

    it('installs from the lock, then sets drive up without prompts', async () => {
      // ARRANGE
      // ACT
      await run({ ...SKILLS, integrations: [...SKILLS.integrations, 'archgate'] });
      // ASSERT
      const restore = calls.findIndex((call) => call.includes('experimental_install'));
      const drive = calls.indexOf(
        'node .agents/skills/drive/scripts/drive.ts setup --approve-learnings --agent-type archgate:developer',
      );
      expect(calls.indexOf('npx husky')).toBeLessThan(restore);
      expect(restore).toBeLessThan(drive);
      expect(calls[restore]).toMatch(/skills@\d+\.\d+\.\d+ experimental_install/);
    });

    it('runs no script the commit skill ships, because the plan writes the hook itself', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(calls.filter((call) => call.includes('setup-husky'))).toEqual([]);
    });

    it('leaves check:docs as init wrote it when drive appends a check of its own', async () => {
      // ARRANGE
      const manifest = join(cwd, 'package.json');
      const scriptNow = () => (JSON.parse(readFileSync(manifest, 'utf8')) as PackageJson).scripts['check:docs'];
      let written = '';
      onRun = (request) => {
        if (!request.args.includes('setup')) return;
        written = scriptNow();
        writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(written, `${written} && hancrafted nonsense`));
      };
      // ACT
      await run({ integrations: ['skills', 'markdown'] });
      // ASSERT
      expect(written).toContain('learnings.ts check');
      expect(scriptNow()).toBe(written);
    });

    it('declares the drive files its setup writes, so a render can report them', async () => {
      // ARRANGE
      // ACT
      const { actions } = await run(SKILLS);
      // ASSERT
      const setup = actions.find((action) => action.kind === 'runCommand' && action.args.includes('setup'));
      expect(setup).toMatchObject({ writes: expect.arrayContaining(['docs/drive/binding.yml']) });
    });

    it.each([
      ['#', ['git config core.commentChar ;']],
      ['#!', ['git config core.commentChar ;']],
      [';', []],
      ['auto', []],
    ])('sets core.commentChar only when git would strip a ### heading (%s)', async (commentString, expected) => {
      // ARRANGE
      const facts: Facts = { ...GREENFIELD, commentString };
      // ACT
      await run(SKILLS, facts);
      // ASSERT
      expect(calls.filter((call) => call.startsWith('git config'))).toEqual(expected);
    });

    it('never enables the Matt Pocock plugin', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS);
      // ASSERT
      expect(calls.join('\n')).not.toContain('plugin');
    });
  });
});
