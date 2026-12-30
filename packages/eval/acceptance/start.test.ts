import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLAUDE_AGENT,
  COPILOT_AGENT,
  evalProject,
  promptfooOfVersion,
  SUITE,
  type Case,
  type SuiteDescription,
} from './support/eval-project.ts';
import { OPT_IN } from './support/offline-run.ts';

const GREETS: Case = { id: 'GRT01', title: 'the agent greets', assert: [{ type: 'contains', value: 'good morning' }] };
const OFFLINE: SuiteDescription = { cases: [GREETS] };
const QUICK = { promptfoo: promptfooOfVersion('0.0.1') };

describe('success cases', () => {
  it.each([{ args: ['--help'] }, { args: [] }])('explains the command for $args', ({ args }) => {
    // ARRANGE
    const project = evalProject(OFFLINE, QUICK);

    // ACT
    const outcome = project.runEvalCommand(args);

    // ASSERT
    expect(outcome.status).toBe(0);
    for (const option of ['--ref', '--regrade', '--trace-content', '--repo', 'export']) {
      expect(outcome.stdout).toContain(option);
    }
  });
});

describe('failure cases', () => {
  it.each([CLAUDE_AGENT, COPILOT_AGENT])('starts no real $label without the opt-in, and names the opt-in', (agent) => {
    // ARRANGE
    const project = evalProject({ ...OFFLINE, providers: [agent] }, QUICK);

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(OPT_IN);
    expect(project.startedRealAgents()).toEqual([]);
    expect(project.runNames()).toEqual([]);
  });

  it('names the config file that a suite lacks', () => {
    // ARRANGE
    const suite = 'no-such-suite';
    const project = evalProject(OFFLINE, QUICK);

    // ACT
    const outcome = project.runEvalCommand([suite]);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(join('evals/skills', suite, 'promptfooconfig.yaml'));
  });

  it('names a commit that it cannot find and starts no run', () => {
    // ARRANGE
    const project = evalProject(OFFLINE, QUICK);

    // ACT
    const outcome = project.runEval(['--ref', 'no-such-branch']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('no-such-branch');
    expect(project.runNames()).toEqual([]);
  });

  it('says how to install promptfoo when the project has none', () => {
    // ARRANGE
    const project = evalProject(OFFLINE, { promptfoo: false });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toMatch(/npm install .*promptfoo@/);
    expect(project.runNames()).toEqual([]);
  });

  it('refuses to regrade when no run is stored', () => {
    // ARRANGE
    const project = evalProject(OFFLINE, QUICK);

    // ACT
    const outcome = project.runEval(['--regrade']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(join(SUITE, 'results'));
    expect(project.runNames()).toEqual([]);
  });
});

describe('edge cases', () => {
  it.each([
    { problem: 'a second --ref', args: ['--ref', 'HEAD', '--ref', 'main'], named: '--ref' },
    { problem: 'a --ref without a value', args: ['--ref'], named: '--ref' },
    { problem: '--trace-content with --regrade', args: ['--regrade', '--trace-content'], named: '--trace-content' },
  ])('refuses $problem', ({ args, named }) => {
    // ARRANGE
    const project = evalProject(OFFLINE, QUICK);

    // ACT
    const outcome = project.runEval(args);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(named);
    expect(project.runNames()).toEqual([]);
  });

  it('refuses an effort that the agent does not have', () => {
    // ARRANGE
    const agent = { ...CLAUDE_AGENT, config: { ...CLAUDE_AGENT.config, effort: 'enormous' } };
    const project = evalProject({ ...OFFLINE, providers: [agent] }, QUICK);

    // ACT
    const outcome = project.runEval([], { agents: { claude: '/usr/bin/false' } });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('effort');
    expect(project.runNames()).toEqual([]);
  });
});
