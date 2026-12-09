import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Case, Cli } from '../core/types.ts';
import { agentFor } from './registry.ts';

const FAKE = path.join(import.meta.dirname, '../fixtures/fake-cli/fake-cli.sh');
const scratch = mkdtempSync(path.join(tmpdir(), 'agents-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

function repo(): { root: string; first: string; second: string } {
  const root = mkdtempSync(path.join(scratch, 'repo-'));
  git(root, 'init', '-q');
  mkdirSync(path.join(root, 'skills/refine'), { recursive: true });
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'skill-v1\n');
  mkdirSync(path.join(root, 'skills/refine/scripts'), { recursive: true });
  writeFileSync(path.join(root, 'skills/refine/scripts/home.sh'), 'echo home\n');
  writeFileSync(path.join(root, 'skills/refine/scripts/phase.sh'), 'echo phase\n');
  writeFileSync(path.join(root, 'skills/refine/scripts/home.test.ts'), 'not a script\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'one');
  const first = git(root, 'rev-parse', 'HEAD');
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'skill-v2\n');
  git(root, 'commit', '-q', '-am', 'two');
  return { root, first, second: git(root, 'rev-parse', 'HEAD') };
}

function fixture(): string {
  const dir = mkdtempSync(path.join(scratch, 'fixture-'));
  mkdirSync(path.join(dir, 'docs/agents/skill-home/refine/local'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/agents/skill-home/refine/local/calibration.md'), 'saved-profile\n');
  return dir;
}

const caseOf = (extra: Partial<Case> = {}): Case => ({
  id: 'a',
  phase: 'calibration',
  source: 'idea: a tiny tool',
  checks: [],
  ...extra,
});

const logPath = (): string => path.join(mkdtempSync(path.join(scratch, 'log-')), 'calls.log');
const calls = (log: string): string[][] =>
  readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => line.split('|'));

function setup(cli: Cli, log: string, extra = {}) {
  const { root, first, second } = repo();
  const agent = agentFor(cli, { repoRoot: root, binary: FAKE, parent: scratch, ...extra });
  return { agent, first, second, env: { FAKE_CLI_LOG: log } };
}

function withEnv<T>(env: Record<string, string>, body: () => Promise<T>): Promise<T> {
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  return body().finally(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

describe('agent adapters against a fake CLI', () => {
  describe('success cases', () => {
    it.each(['claude', 'copilot'] as const)(
      '%s: installs the skill from the ref, runs one message and returns the output',
      async (cli) => {
        // ARRANGE
        const log = logPath();
        const { agent, first, env } = setup(cli, log);

        // ACT
        const evidence = await withEnv(env, () =>
          agent.run({ skill: 'refine', testCase: caseOf({ fixture: fixture() }), ref: first, runId: 'run-1' }),
        );

        // ASSERT
        expect(evidence.output).toContain('skill=skill-v1');
        expect(evidence.output).toContain('fixture=saved-profile');
        expect(evidence.output).toContain('msg=/refine idea: a tiny tool');
        expect(evidence.cli).toBe(cli);
        expect(evidence.exitCode).toBe(0);
      },
    );

    it('runs the same case on two refs and shows each ref its own skill', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, second, env } = setup('claude', log);
      const request = { skill: 'refine', testCase: caseOf() };

      // ACT
      const [before, after] = await withEnv(env, () =>
        Promise.all([
          agent.run({ ...request, ref: first, runId: 'r1' }),
          agent.run({ ...request, ref: second, runId: 'r2' }),
        ]),
      );

      // ASSERT
      expect([before.output.includes('skill=skill-v1'), after.output.includes('skill=skill-v2')]).toEqual([true, true]);
    });

    it('removes the workspace after the run and hands back what the run wrote', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('copilot', log);

      // ACT
      const evidence = await withEnv(env, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );
      const [workspace] = calls(log)[0];

      // ASSERT
      expect(existsSync(workspace)).toBe(false);
      expect(evidence.files['out/result.md']).toBe('written by the fake cli\n');
    });

    it('collects tool calls from the Claude stream', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);

      // ACT
      const evidence = await withEnv(env, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(evidence.toolCalls).toEqual([{ name: 'Agent', input: { model: 'haiku' } }]);
    });

    it('stamps the run id on the session and on the trace attributes', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);

      // ACT
      await withEnv(env, () => agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'run-42' }));
      const [, session, attributes] = calls(log)[0];

      // ASSERT
      expect([session, attributes]).toEqual(['run-42', 'eval.run_id=run-42']);
    });
  });

  describe('failure cases', () => {
    it('never uses a cached response: the same request reaches the CLI every time', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);
      const request = { skill: 'refine', testCase: caseOf(), ref: first };

      // ACT
      await withEnv(env, async () => {
        await agent.run({ ...request, runId: 'r1' });
        await agent.run({ ...request, runId: 'r1' });
      });

      // ASSERT
      expect(calls(log)).toHaveLength(2);
    });

    it('records a non-zero exit instead of throwing and still removes the workspace', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);

      // ACT
      const evidence = await withEnv({ ...env, FAKE_CLI_EXIT: '3' }, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(evidence.exitCode).toBe(3);
      expect(existsSync(calls(log)[0][0])).toBe(false);
    });

    it('rejects when the CLI binary does not exist', async () => {
      // ARRANGE
      const { root, first } = repo();
      const agent = agentFor('claude', { repoRoot: root, binary: path.join(scratch, 'no-such-cli'), parent: scratch });

      // ACT
      const attempt = agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' });

      // ASSERT
      await expect(attempt).rejects.toThrow();
    });
  });

  describe('edge cases', () => {
    it('gives Copilot scoped tool permissions and Claude an allow-list, never allow-all or a bypass', async () => {
      // ARRANGE
      const claudeLog = logPath();
      const copilotLog = logPath();
      const claude = setup('claude', claudeLog);
      const copilot = setup('copilot', copilotLog);

      // ACT
      await withEnv(claude.env, () =>
        claude.agent.run({ skill: 'refine', testCase: caseOf(), ref: claude.first, runId: 'r1' }),
      );
      await withEnv(copilot.env, () =>
        copilot.agent.run({ skill: 'refine', testCase: caseOf(), ref: copilot.first, runId: 'r1' }),
      );
      const claudeArgs = calls(claudeLog)[0][3];
      const copilotArgs = calls(copilotLog)[0][3];

      // ASSERT
      expect(copilotArgs).toContain('--allow-tool=');
      expect(copilotArgs).not.toMatch(/--allow-all|--yolo/);
      expect(claudeArgs).toContain('--allowedTools');
      expect(claudeArgs).not.toMatch(/dangerously-skip-permissions|bypassPermissions/);
    });

    it('scopes Claude shell access to the skill scripts and read-only git, and denies pushes and config', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);

      // ACT
      await withEnv(env, () => agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }));
      const args = calls(log)[0][3];

      // ASSERT
      expect(args).not.toContain('Bash(bash:*)');
      expect(args).not.toContain('Bash(git:*)');
      expect(args).not.toContain('Bash(bash .claude/skills/refine/scripts/:*)');
      expect(args).toContain('Bash(bash .claude/skills/refine/scripts/home.sh:*)');
      expect(args).toContain('Bash(bash .claude/skills/refine/scripts/phase.sh:*)');
      expect(args).not.toContain('home.test.ts');
      expect(args).toContain('Bash(git status:*)');
      expect(args).toMatch(/--disallowedTools \S*Bash\(git push:\*\)\S*Bash\(git config:\*\)/);
    });

    it('scopes Copilot shell access to the skill scripts and read-only git, and denies pushes and config', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('copilot', log);

      // ACT
      await withEnv(env, () => agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }));
      const args = calls(log)[0][3];

      // ASSERT
      expect(args).not.toContain('--allow-tool=shell(bash)');
      expect(args).not.toContain('--allow-tool=shell(git:*)');
      expect(args).not.toContain('--allow-tool=shell(bash .github/skills/refine/scripts/:*)');
      expect(args).toContain('--allow-tool=shell(bash .github/skills/refine/scripts/home.sh:*)');
      expect(args).toContain('--allow-tool=shell(bash .github/skills/refine/scripts/phase.sh:*)');
      expect(args).not.toContain('home.test.ts');
      expect(args).toContain('--allow-tool=shell(git status)');
      expect(args).toContain('--deny-tool=shell(git push)');
      expect(args).toContain('--deny-tool=shell(git config)');
    });

    it('lets Copilot write files under .scratch and docs, not only the folders themselves', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('copilot', log);

      // ACT
      await withEnv(env, () => agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }));
      const args = calls(log)[0][3];

      // ASSERT
      expect(args).toMatch(/--allow-tool=write\(\S+\/\.scratch\/\*\*\)/);
      expect(args).toMatch(/--allow-tool=write\(\S+\/docs\/\*\*\)/);
    });

    it('uses an explicit message over the default /skill source', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('copilot', log);

      // ACT
      const evidence = await withEnv(env, () =>
        agent.run({ skill: 'refine', testCase: caseOf({ message: 'recalibrate' }), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(evidence.output).toContain('msg=recalibrate');
    });
  });

  describe('isolation cases', () => {
    it.each(['claude', 'copilot'] as const)('%s: gives the CLI no GIT_ variables', async (cli) => {
      // ARRANGE
      const log = logPath();
      const gitLog = logPath();
      const { agent, first, env } = setup(cli, log);

      // ACT
      await withEnv(
        { ...env, FAKE_CLI_GIT_ENV_LOG: gitLog, GIT_DIR: '/somewhere/else/.git', GIT_WORK_TREE: '/x' },
        () => agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(readFileSync(gitLog, 'utf8')).toBe('');
    });

    it('gives the tracing script no GIT_ variables', async () => {
      // ARRANGE
      const log = logPath();
      const gitLog = logPath();
      const script = path.join(scratch, 'tracing-probe.sh');
      writeFileSync(script, `#!/usr/bin/env bash\nenv | grep '^GIT_' >>"${gitLog}" || true\necho '{}'\n`);
      const { agent, first, env } = setup('claude', log, { tracingScript: script });

      // ACT
      await withEnv({ ...env, GIT_DIR: '/somewhere/else/.git' }, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(readFileSync(gitLog, 'utf8')).toBe('');
    });
  });

  describe('failure evidence', () => {
    it('reports a non-zero exit of the CLI in the evidence', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('claude', log);

      // ACT
      const evidence = await withEnv({ ...env, FAKE_CLI_EXIT: '3' }, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(evidence.exitCode).toBe(3);
    });

    it('marks Copilot tool calls as not observable', async () => {
      // ARRANGE
      const log = logPath();
      const { agent, first, env } = setup('copilot', log);

      // ACT
      const evidence = await withEnv(env, () =>
        agent.run({ skill: 'refine', testCase: caseOf(), ref: first, runId: 'r1' }),
      );

      // ASSERT
      expect(evidence.toolCallsObserved).toBe(false);
    });
  });
});
