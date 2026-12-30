import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLAUDE_AGENT,
  COPILOT_AGENT,
  evalProject,
  everythingPrinted,
  FAKE_AGENT,
  outputsOf,
  promptfooOfVersion,
  reportedResults,
  SKILL,
  type Case,
} from './support/eval-project.ts';
import {
  claudeReply,
  claudeToolCall,
  codeGrader,
  graderThatCannotGrade,
  graderThatSays,
  graderThatShowsItsInput,
  numberedClaude,
  standIn,
  whenAskedFor,
} from './support/stand-ins.ts';
import { temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const GREETS: Case = {
  id: 'GRT01',
  title: 'the agent greets',
  message: 'good morning',
  assert: [{ type: 'contains', value: 'good morning' }],
};
const CONFUSES_DAY_AND_NIGHT: Case = {
  id: 'GRT02',
  title: 'the agent wishes a good night',
  message: 'good morning',
  assert: [{ type: 'contains', value: 'good night' }],
};
const PASSED = { passed: '1/1', atLeastOnce: 'pass@1 yes', always: 'pass^1 yes' };
const FAILED = { passed: '0/1', atLeastOnce: 'pass@1 no', always: 'pass^1 no' };

describe('success cases', () => {
  it('passes a suite whose case passes, stores report, rows and traces and what the viewer reads, and adds only the results to the suite', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    const before = readdirSync(project.suiteFolder);

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    const run = project.latestRun();
    const result = expect.objectContaining({ agent: 'fake', title: GREETS.title, ...PASSED });
    expect(project.runNames()).toEqual([expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/)]);
    expect(run.rows).toEqual([expect.objectContaining({ success: true })]);
    expect(reportedResults(run.report)).toContainEqual(result);
    expect(reportedResults(outcome.stdout)).toContainEqual(result);
    expect(run.traces).toContain('fake_cli.interaction');
    expect(readdirSync(join(project.folder, 'evals/.promptfoo/db'))).not.toEqual([]);
    expect(readdirSync(project.suiteFolder).toSorted()).toEqual([...before, 'results'].toSorted());
  });

  it('gives the agent the message, the skill and the fixture of the project that --repo names', () => {
    // ARRANGE
    const project = evalProject({
      cases: [{ ...GREETS, vars: { fixture: 'note-present' } }],
      files: { 'fixtures/note-present/NOTE.md': 'remember the milk\n' },
    });
    const elsewhere = temporaryFolder();

    // ACT
    const outcome = project.runEval(['--repo', project.folder], { cwd: elsewhere });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(outputsOf(project.latestRun())).toEqual(['skill=first edition note=remember the milk msg=good morning']);
    expect(readdirSync(elsewhere)).toEqual([]);
  });

  it('starts the agent with its model, effort and context window in a folder outside the project, and removes it', () => {
    // ARRANGE
    const agent = standIn(claudeReply('good morning'));
    const settings = { model: 'agent-model-1', effort: 'low', contextWindow: 1_000_000 };
    const provider = { ...CLAUDE_AGENT, config: { ...CLAUDE_AGENT.config, ...settings } };
    const project = evalProject({ cases: [GREETS], providers: [provider] });

    // ACT
    const outcome = project.runEval([], { agents: { claude: agent.program } });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    const calls = agent.calls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.arguments).toEqual(expect.arrayContaining(['agent-model-1', 'low', '1000000']));
    expect(calls[0]?.folder).toMatch(/^\/./);
    expect(calls[0]?.folder.startsWith(project.folder)).toBe(false);
    expect(existsSync(calls[0]?.folder ?? '/')).toBe(false);
  });

  it('shows a grader what the agent did in its workspace', () => {
    // ARRANGE
    const agent = standIn(
      [
        'git tag marker "$(git hash-object -w NOTE.md)"',
        'echo hello > greeting.txt',
        'rm NOTE.md',
        'echo careful >&2',
        claudeToolCall('Write', { file_path: 'greeting.txt' }),
        claudeToolCall('Skill', { skill: SKILL }),
        claudeReply('done'),
      ].join('\n'),
    );
    const project = evalProject({
      providers: [CLAUDE_AGENT],
      cases: [
        {
          ...GREETS,
          vars: { fixture: 'note-present' },
          assert: [codeGrader('looks'), { type: 'skill-used', value: SKILL }],
        },
      ],
      files: { 'fixtures/note-present/NOTE.md': 'remember the milk\n', ...graderThatShowsItsInput('looks') },
    });

    // ACT
    const outcome = project.runEval([], { agents: { claude: agent.program } });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    const { report, rows } = project.latestRun();
    expect(JSON.parse(rows[0]?.gradingResult?.componentResults[0]?.reason ?? '{}')).toMatchObject({
      toolCalls: [
        { name: 'Write', input: { file_path: 'greeting.txt' } },
        { name: 'Skill', input: { skill: SKILL } },
      ],
      toolCallsObserved: true,
      files: { 'greeting.txt': 'hello\n' },
      removedFiles: ['NOTE.md'],
      changedRefs: ['refs/tags/marker'],
      exitCode: 0,
      stderr: 'careful\n',
      timedOut: false,
    });
    expect(reportedResults(report)).toContainEqual(expect.objectContaining({ grader: 'looks', ...PASSED }));
    expect(reportedResults(report)).toContainEqual(expect.objectContaining({ grader: 'skill-used', ...PASSED }));
  });

  it('starts the real agent after the opt-in', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS], providers: [CLAUDE_AGENT] });

    // ACT
    project.runEval([], { agents: { optedIn: true } });

    // ASSERT
    expect(project.startedRealAgents()).toEqual(['claude']);
  });
});

describe('failure cases', () => {
  it('fails when one case fails, and reports the passed, the failed and the ungraded case apart', () => {
    // ARRANGE
    const unclear: Case = { ...GREETS, id: 'GRT03', title: 'the mood is right', assert: [codeGrader('reads-mood')] };
    const project = evalProject({
      cases: [GREETS, CONFUSES_DAY_AND_NIGHT, unclear],
      files: graderThatCannotGrade('reads-mood'),
    });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    const results = reportedResults(project.latestRun().report);
    expect(results).toContainEqual(expect.objectContaining({ title: GREETS.title, ...PASSED }));
    expect(results).toContainEqual(expect.objectContaining({ title: CONFUSES_DAY_AND_NIGHT.title, ...FAILED }));
    const ungraded = results.filter(({ title }) => title === unclear.title);
    expect(ungraded.map(({ passed }) => passed)).toEqual(['0/0', '0/0']);
    expect(JSON.stringify(ungraded)).not.toContain('yes');
  });

  it('fails when the filters select no case', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });

    // ACT
    const outcome = project.runEval(['--filter-metadata', 'id=NONE99']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('filter');
  });

  it('passes no case whose agent failed or said nothing, or whose workspace the harness cannot build', () => {
    // ARRANGE
    const agent = standIn(
      [
        whenAskedFor('please crash', `${claudeReply('good morning')}\nexit 7`),
        whenAskedFor('stay silent', 'exit 0'),
        claudeReply('good morning'),
      ].join('\n'),
    );
    const assert = [{ type: 'not-contains', value: 'good night' }];
    const vars = { fixture: 'brings-a-skill' };
    const project = evalProject({
      cases: [
        { id: 'GRT01', title: 'the agent crashes', message: 'please crash', assert },
        { id: 'GRT02', title: 'the agent is silent', message: 'stay silent', assert },
        { id: 'GRT03', title: 'the fixture brings the skill', vars, assert },
        { id: 'GRT04', title: 'the checkout is unknown', vars: { checkout: 'somewhere' }, assert },
      ],
      providers: [CLAUDE_AGENT],
      files: { [`fixtures/brings-a-skill/.claude/skills/${SKILL}/SKILL.md`]: 'another edition\n' },
    });

    // ACT
    const outcome = project.runEval([], { agents: { claude: agent.program } });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    const { rows } = project.latestRun();
    expect(rows).toHaveLength(4);
    expect(rows.filter(({ success }) => success)).toEqual([]);
    expect(rows.find(({ testCase }) => testCase.metadata.id === 'GRT01')?.error).toContain('exit 7');
    expect(rows.find(({ testCase }) => testCase.metadata.id === 'GRT03')?.error).toContain('brings-a-skill');
    expect(rows.find(({ testCase }) => testCase.metadata.id === 'GRT04')?.error).toContain('somewhere');
  });
});

describe('edge cases', () => {
  it('counts the repeats of a case for each agent, so a case that passes once is not reliable', () => {
    // ARRANGE
    const agent = numberedClaude();
    const project = evalProject({
      cases: [{ ...GREETS, message: 'number 1', assert: [{ type: 'contains', value: 'number 1' }] }],
      providers: [FAKE_AGENT, CLAUDE_AGENT],
      repeat: 3,
    });

    // ACT
    const outcome = project.runEval([], { agents: { claude: agent.program } });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    const results = reportedResults(project.latestRun().report);
    expect(results).toContainEqual(
      expect.objectContaining({ agent: 'fake', passed: '3/3', atLeastOnce: 'pass@3 yes', always: 'pass^3 yes' }),
    );
    expect(results).toContainEqual(
      expect.objectContaining({ agent: 'claude', passed: '1/3', atLeastOnce: 'pass@3 yes', always: 'pass^3 no' }),
    );
  });

  it('passes filters on to promptfoo, needs no opt-in for an agent they drop, and warns about an unknown promptfoo', () => {
    // ARRANGE
    const version = '0.99.0';
    const project = evalProject(
      { cases: [GREETS, CONFUSES_DAY_AND_NIGHT], providers: [FAKE_AGENT, COPILOT_AGENT] },
      { promptfoo: promptfooOfVersion(version) },
    );

    // ACT
    const outcome = project.runEval([
      '--filter-metadata',
      `id=${GREETS.id}`,
      '--',
      '--filter-providers',
      `^${FAKE_AGENT.label}$`,
    ]);

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows.map((row) => row.testCase.metadata.id)).toEqual([GREETS.id]);
    expect(project.startedRealAgents()).toEqual([]);
    expect(outcome.stderr).toContain(version);
  });

  it('starts the agent in a linked worktree, where the ignored files of the fixture are missing', () => {
    // ARRANGE
    const agent = standIn(
      `if [ -e secret.txt ]; then ${claudeReply('secret here')}; else ${claudeReply('no secret')}; fi`,
    );
    const vars = { fixture: 'ignored-file' };
    const project = evalProject({
      cases: [
        { ...GREETS, vars, assert: [{ type: 'equals', value: 'secret here' }] },
        {
          ...CONFUSES_DAY_AND_NIGHT,
          vars: { ...vars, checkout: 'linked-worktree' },
          assert: [{ type: 'equals', value: 'no secret' }],
        },
      ],
      providers: [CLAUDE_AGENT],
      files: { 'fixtures/ignored-file/.gitignore': 'secret.txt\n', 'fixtures/ignored-file/secret.txt': 'hush\n' },
    });

    // ACT
    const outcome = project.runEval([], { agents: { claude: agent.program } });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows).toHaveLength(2);
  });

  it('keeps what was said out of the traces unless the run asks for it, and then says so', () => {
    // ARRANGE
    const switches = '$OTEL_LOG_USER_PROMPTS$OTEL_LOG_ASSISTANT_RESPONSES$OTEL_LOG_TOOL_DETAILS$OTEL_LOG_TOOL_CONTENT';
    const agent = standIn(claudeReply(`confidential reply ${switches}`));
    const message = 'a confidential question';
    const reason = 'a confidential reason';
    const project = evalProject({
      cases: [{ ...GREETS, message, assert: [codeGrader('comments')] }],
      providers: [CLAUDE_AGENT],
      files: graderThatSays('comments', true, reason),
    });
    const agents = { claude: agent.program };

    // ACT
    project.runEval([], { agents });
    const quiet = project.latestRun();
    const outcome = project.runEval(['--trace-content'], { agents });
    const open = project.latestRun();

    // ASSERT
    expect(outputsOf(quiet)).toEqual(['confidential reply 0000']);
    expect(quiet.traces).not.toContain('confidential');
    expect(quiet.report).not.toContain('--trace-content');
    expect(open.name).not.toBe(quiet.name);
    expect(outputsOf(open)).toEqual(['confidential reply 1111']);
    expect(open.traces).toContain(reason);
    expect(open.report).toContain('--trace-content');
    expect(outcome.stderr).toContain('trace content');
  });
});
