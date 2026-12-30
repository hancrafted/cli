import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLAUDE_AGENT,
  claudeReply,
  claudeToolCall,
  codeGrader,
  COPILOT_AGENT,
  evalProject,
  everythingPrinted,
  FAKE_AGENT,
  graderFile,
  linesOfCase,
  outputsOf,
  promptfooOfVersion,
  SKILL,
  standInProgram,
  type Case,
} from './support/eval-project.ts';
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

describe('success cases', () => {
  it('passes a suite whose cases pass and stores the report, the rows and the traces of the run', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    const run = project.latestRun();
    expect(project.runNames()).toEqual([expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/)]);
    expect(run.rows).toEqual([expect.objectContaining({ success: true })]);
    expect(linesOfCase(run.report, GREETS.title)).toContainEqual(
      expect.stringMatching(/fake.*pass@1 yes.*pass\^1 yes/),
    );
    expect(linesOfCase(outcome.stdout, GREETS.title)).toEqual(
      expect.arrayContaining(linesOfCase(run.report, GREETS.title)),
    );
    expect(run.spans).toContainEqual(expect.objectContaining({ name: 'fake_cli.interaction' }));
  });

  it('gives the agent the message, the skill and the fixture in a workspace outside the project', () => {
    // ARRANGE
    const project = evalProject({
      cases: [{ ...GREETS, vars: { fixture: 'note-present' } }],
      files: { 'fixtures/note-present/NOTE.md': 'remember the milk\n' },
    });

    // ACT
    project.runEval();

    // ASSERT
    expect(outputsOf(project.latestRun())).toEqual(['skill=first edition note=remember the milk msg=good morning']);
    expect(existsSync(join(project.folder, 'out'))).toBe(false);
  });

  it('shows a grader the tool calls, the skill calls and the files that the agent wrote and deleted', () => {
    // ARRANGE
    const agent = standInProgram(
      [
        'echo hello > greeting.txt',
        'rm NOTE.md',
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
          assert: [codeGrader('writes-greeting'), { type: 'skill-used', value: SKILL }],
        },
      ],
      files: {
        'fixtures/note-present/NOTE.md': 'remember the milk\n',
        ...graderFile(
          'writes-greeting',
          `const { files, removedFiles, toolCalls } = context.metadata;
          const seen = JSON.stringify([files, removedFiles, toolCalls.map(({ name }) => name)]);
          const pass = seen === '[{"greeting.txt":"hello\\\\n"},["NOTE.md"],["Write","Skill"]]';
          return { pass, score: pass ? 1 : 0, reason: seen };`,
        ),
      },
    });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: agent });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    const lines = linesOfCase(project.latestRun().report, GREETS.title);
    expect(lines).toContainEqual(expect.stringMatching(/writes-greeting.*pass@1 yes/));
    expect(lines).toContainEqual(expect.stringMatching(/skill-used.*pass@1 yes/));
  });

  it('hands every other argument to promptfoo, so a filter selects one case', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS, CONFUSES_DAY_AND_NIGHT] });

    // ACT
    const outcome = project.runEval(['--filter-metadata', `id=${GREETS.id}`]);

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows.map((row) => row.testCase.metadata.id)).toEqual([GREETS.id]);
  });

  it('runs the suite of the project that --repo names', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    const elsewhere = temporaryFolder();

    // ACT
    const outcome = project.runEval(['--repo', project.folder], {}, elsewhere);

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows).toHaveLength(1);
    expect(readdirSync(elsewhere)).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails when one case fails, and the report shows which one', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS, CONFUSES_DAY_AND_NIGHT] });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    const { report } = project.latestRun();
    expect(linesOfCase(report, GREETS.title)).toContainEqual(expect.stringContaining('pass@1 yes'));
    expect(linesOfCase(report, CONFUSES_DAY_AND_NIGHT.title)).toContainEqual(
      expect.stringMatching(/pass@1 no.*pass\^1 no/),
    );
  });

  it('fails when the filters select no case', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });

    // ACT
    const outcome = project.runEval(['--filter-metadata', 'id=NONE99']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('no row ran');
  });

  it('does not grade the reply of an agent that exits with an error', () => {
    // ARRANGE
    const agent = standInProgram(`${claudeReply('good morning')}\nexit 7`);
    const project = evalProject({ cases: [GREETS], providers: [CLAUDE_AGENT] });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: agent });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([
      expect.objectContaining({ success: false, error: expect.stringContaining('exit 7') }),
    ]);
  });

  it('does not pass an agent that replies with nothing, although the grader only looks for a forbidden word', () => {
    // ARRANGE
    const agent = standInProgram('exit 0');
    const project = evalProject({
      cases: [{ ...GREETS, assert: [{ type: 'not-contains', value: 'good night' }] }],
      providers: [CLAUDE_AGENT],
    });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: agent });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([expect.objectContaining({ success: false })]);
  });
});

describe('edge cases', () => {
  it('counts the repeats of a case, so a case that passes once is not reliable', () => {
    // ARRANGE
    const marker = join(temporaryFolder(), 'first');
    const agent = standInProgram(
      `if mkdir '${marker}' 2>/dev/null; then ${claudeReply('good morning')}; else ${claudeReply('go away')}; fi`,
    );
    const project = evalProject({ cases: [GREETS], providers: [CLAUDE_AGENT], repeat: 3 });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: agent });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(linesOfCase(project.latestRun().report, GREETS.title)).toContainEqual(
      expect.stringMatching(/1\/3.*pass@3 yes.*pass\^3 no/),
    );
  });

  it('counts a run that no grader could grade as not graded and not as passed', () => {
    // ARRANGE
    const project = evalProject({
      cases: [{ ...GREETS, assert: [codeGrader('reads-mood')] }],
      files: graderFile(
        'reads-mood',
        "return { pass: true, score: 1, reason: 'not graded: no mood', metadata: { outcome: 'not-graded' } };",
      ),
    });

    // ACT
    project.runEval();

    // ASSERT
    const lines = linesOfCase(project.latestRun().report, GREETS.title);
    expect(lines).toContainEqual(expect.stringMatching(/reads-mood.*0\/0.*not graded/));
    expect(lines.join('\n')).not.toContain('yes');
  });

  it('runs a suite that also names a real agent when a filter keeps only the stand-in', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS], providers: [FAKE_AGENT, COPILOT_AGENT] });

    // ACT
    const outcome = project.runEval(['--', '--filter-providers', '^fake$']);

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows).toHaveLength(1);
    expect(project.startedRealAgents()).toEqual([]);
  });

  it('leaves nothing in the suite folder but the results', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    const before = readdirSync(project.suiteFolder);

    // ACT
    project.runEval();

    // ASSERT
    expect(readdirSync(project.suiteFolder).toSorted()).toEqual([...before, 'results'].toSorted());
  });

  it('starts the agent in a linked worktree, where the ignored files of the fixture are missing', () => {
    // ARRANGE
    const agent = standInProgram(
      `if [ -e secret.txt ]; then ${claudeReply('secret here')}; else ${claudeReply('no secret')}; fi`,
    );
    const files = { 'fixtures/ignored-file/.gitignore': 'secret.txt\n', 'fixtures/ignored-file/secret.txt': 'hush\n' };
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
      files,
    });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: agent });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(project.latestRun().rows).toHaveLength(2);
  });

  it('says in the report that the traces hold content when the run asked for it', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });

    // ACT
    project.runEval();
    const without = project.latestRun().report;
    const outcome = project.runEval(['--trace-content']);
    const reports = project.runNames().length;

    // ASSERT
    expect(reports).toBe(2);
    expect(without).not.toContain('--trace-content');
    expect(outcome.stderr).toContain('trace content');
    expect(outcome.stdout).toContain('--trace-content');
  });

  it('warns about a promptfoo version that it does not know, and still runs', () => {
    // ARRANGE
    const version = '0.99.0';
    const project = evalProject({ cases: [GREETS] }, { promptfoo: promptfooOfVersion(version) });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(outcome.stderr).toContain(version);
  });
});
