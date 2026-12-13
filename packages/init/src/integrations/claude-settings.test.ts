import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Facts } from '../detect/facts.types.ts';
import type { Answers } from '../plan/plan.types.ts';
import { runHarness } from '../testing.ts';

const greenfield: Facts = {
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  commentString: '#',
  existing: [],
};

const assets = treeAssets(sourceTreeRoot());

let cwd: AbsolutePath;

let calls: ProcessRequest[];

const ports = () => {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) => {
    calls.push(request);
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  return { ...real, proc: { ...real.proc, run } };
};

const run = (answers: Answers, options: { facts?: Facts } = {}) =>
  runHarness(ports(), answers, {
    cwd,
    facts: options.facts ?? greenfield,
    version: '0.2.0',
  });

const ANSWERS: Answers = { integrations: ['archgate', 'claude-settings'] };

const DRIVE_HOOKS = {
  SubagentStart: [{ hooks: [{ type: 'command', command: 'node drive start' }] }],
  SubagentStop: [{ hooks: [{ type: 'command', command: 'node drive stop' }] }],
};

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-claude-')) as AbsolutePath;
  calls = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

interface Settings {
  agent: string;
  autoMemoryEnabled: boolean;
  enabledPlugins: Record<string, boolean>;
  extraKnownMarketplaces: { archgate: { source: { url: string } } };
  permissions: { allow: string[]; deny: string[] };
  hooks: unknown;
  env: unknown;
}

const settings = (): Settings => JSON.parse(readFileSync(join(cwd, '.claude/settings.json'), 'utf8')) as Settings;

describe('success cases', () => {
  describe('claude-settings', () => {
    it('sets the archgate agent, no auto memory and the archgate plugin', async () => {
      // ARRANGE
      // ACT
      await run(ANSWERS);

      // ASSERT
      const result = settings();
      expect(result.agent).toBe('archgate:developer');
      expect(result.autoMemoryEnabled).toBe(false);
      expect(result.enabledPlugins).toEqual({ 'archgate@archgate': true });
      expect(result.extraKnownMarketplaces.archgate.source.url).toBe('https://plugins.archgate.dev/archgate.git');
    });

    it('sets no archgate agent, plugin, marketplace or skill allowance when archgate is not selected', async () => {
      // ARRANGE
      const answers: Answers = { integrations: ['claude-settings'] };
      // ACT
      await run(answers);
      // ASSERT
      const result = settings();
      expect(result.agent).toBeUndefined();
      expect(result.enabledPlugins).toBeUndefined();
      expect(result.extraKnownMarketplaces).toBeUndefined();
      expect(result.permissions.allow.filter((entry) => entry.includes('archgate'))).toEqual([]);
      expect(result.autoMemoryEnabled).toBe(false);
    });

    it('allows the unattended commands and denies reading .env files', async () => {
      // ARRANGE
      // ACT
      await run(ANSWERS);

      // ASSERT
      const { allow, deny } = settings().permissions;
      expect(allow).toEqual(
        expect.arrayContaining([
          'Bash(npm run verify*)',
          'Bash(git worktree *)',
          'Bash(gh issue view*)',
          'Bash(gh pr create*)',
          'Bash(node .agents/skills/drive/scripts/*)',
          'Bash(hancrafted verify*)',
        ]),
      );
      expect(deny).toEqual(expect.arrayContaining(['Read(./.env)', 'Read(./.env.*)', 'Read(**/.env.*)']));
    });

    it('allows no destructive gh command through a blanket gh rule', async () => {
      // ARRANGE
      // ACT
      await run(ANSWERS);

      // ASSERT
      const { allow } = settings().permissions;
      expect(allow).not.toContain('Bash(gh *)');
      expect(allow).not.toContain('Bash(gh api*)');
      expect(allow.filter((a) => /gh (repo|pr merge|api)/.test(a))).toEqual([]);
    });

    it('writes no settings.local.json and enables no Matt Pocock plugin', async () => {
      // ARRANGE
      // ACT
      await run(ANSWERS);

      // ASSERT
      expect(existsSync(join(cwd, '.claude/settings.local.json'))).toBe(false);
      expect(JSON.stringify(settings().enabledPlugins)).not.toContain('mattpocock');
    });
  });
});

describe('failure cases', () => {
  describe('claude-settings', () => {
    it('refuses to merge into an invalid settings.json and leaves it untouched', async () => {
      // ARRANGE
      mkdirSync(join(cwd, '.claude'));
      const broken = '{ "hooks": ';
      writeFileSync(join(cwd, '.claude/settings.json'), broken);
      // ACT
      const attempt = run(ANSWERS);
      // ASSERT
      await expect(attempt).rejects.toThrow();
      expect(readFileSync(join(cwd, '.claude/settings.json'), 'utf8')).toBe(broken);
    });
  });
});

describe('edge cases', () => {
  describe('claude-settings', () => {
    it('keeps hooks and keys already in the file, and a second run does not duplicate entries', async () => {
      // ARRANGE
      mkdirSync(join(cwd, '.claude'));
      writeFileSync(
        join(cwd, '.claude/settings.json'),
        JSON.stringify({ hooks: DRIVE_HOOKS, env: { A: '1' }, permissions: { allow: ['Bash(ls)'] } }),
      );

      // ACT
      await run(ANSWERS);
      await run(ANSWERS);

      // ASSERT
      const result = settings();
      expect(result.hooks).toEqual(DRIVE_HOOKS);
      expect(result.env).toEqual({ A: '1' });
      expect(result.permissions.allow[0]).toBe('Bash(ls)');
      expect(result.permissions.allow.filter((a) => a === 'Bash(gh issue view*)')).toHaveLength(1);
    });
  });
});
