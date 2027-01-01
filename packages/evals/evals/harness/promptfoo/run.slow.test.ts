import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

import type { ProcessResult } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { cliRunner } from '../testing/host-ports.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const smoke = path.join(repoRoot, 'evals/harness/smoke');
const results = path.join(smoke, 'results');
mkdirSync(results, { recursive: true });
const before = new Set(readdirSync(results));
const childEnvironment = {
  PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
  HOME: homedir(),
  XDG_CONFIG_HOME: path.join(repoRoot, 'node_modules/.absent-user-settings'),
  TMPDIR: tmpdir(),
};
const ROWS_FAILED = 1;
const checkedInSuites = path.join(repoRoot, 'evals/skills');
const suitesNow = (): string[] => (existsSync(checkedInSuites) ? readdirSync(checkedInSuites).sort() : []);
const suitesBefore = suitesNow();
const created = (): string[] => readdirSync(results).filter((name) => !before.has(name));

afterAll(() => {
  for (const name of created()) rmSync(path.join(results, name), { recursive: true, force: true });
});

interface Row {
  traceId: string;
}
interface StoredSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  attributes: Record<string, unknown>;
}

const SETUP_TIMEOUT_MILLISECONDS = Math.round(120_000 * inject('timeoutScale'));
const probeRepo = path.join(repoRoot, `.regrade-probe-${process.pid}`);
const skill = 'regrade-probe';
const emptySkill = 'regrade-empty';
const copilotSkill = 'copilot-probe';
const skillFolder = path.join(probeRepo, 'evals/skills', skill);
const emptySkillFolder = path.join(probeRepo, 'evals/skills', emptySkill);
const copilotSkillFolder = path.join(probeRepo, 'evals/skills', copilotSkill);
const probeResults = path.join(skillFolder, 'results');
const invocations = path.join(skillFolder, 'cli-invocations.log');
const grader = path.join(skillFolder, 'graders/code/saw-note/grade.ts');

const runProbe = (args: string[], environment: Record<string, string> = {}, probe = skill) =>
  hancrafted(['evals', probe, '--repo', probeRepo, ...args], {
    cwd: repoRoot,
    variables: { ...childEnvironment, FAKE_CLI_LOG: invocations, ...environment },
  });
const probeFolders = (): string[] => (existsSync(probeResults) ? readdirSync(probeResults).sort() : []);
const cliCalls = (): number =>
  existsSync(invocations) ? readFileSync(invocations, 'utf8').split('\n').filter(Boolean).length : 0;
const lastInvocation = (): string[] => (readFileSync(invocations, 'utf8').trim().split('\n').at(-1) ?? '').split('|');
const TRACE_CONTENT_FIELD = 3;
const probeSaved = (folder: string) =>
  JSON.parse(readFileSync(path.join(probeResults, folder, 'promptfoo.json'), 'utf8'));

const copyFakeCli = (folder: string): void => {
  cpSync(smoke, folder, {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}results`),
  });
  const casesFile = path.join(folder, 'cases/echo/echo.json');
  const [noteSeen] = JSON.parse(readFileSync(casesFile, 'utf8'));
  writeFileSync(casesFile, JSON.stringify([noteSeen]));
};

interface Regrade {
  readonly scored: ProcessResult;
  readonly regraded: ProcessResult;
  readonly original: string;
  readonly folder: string;
  readonly callsAfterScoring: number;
  readonly callsAfterRegrade: number;
}

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });

function makeProbeRepo(): void {
  cpSync(
    path.join(repoRoot, 'evals/harness/testing/skills/sample-skill'),
    path.join(probeRepo, 'skills/sample-skill'),
    {
      recursive: true,
    },
  );
  mkdirSync(path.join(probeRepo, 'evals'));
  symlinkSync(path.join(repoRoot, 'evals/harness'), path.join(probeRepo, 'evals/harness'), 'dir');
  git(probeRepo, 'init', '-q');
  git(probeRepo, 'add', 'skills');
  git(probeRepo, 'commit', '-q', '-m', 'probe');
  copyFakeCli(skillFolder);
  copyFakeCli(emptySkillFolder);
  copyFakeCli(copilotSkillFolder);
  const config = path.join(copilotSkillFolder, 'promptfooconfig.yaml');
  writeFileSync(config, readFileSync(config, 'utf8').replace('agent: fake', 'agent: copilot'));
}

let regrade: Regrade;
beforeAll(async () => {
  makeProbeRepo();
  const scored = await runProbe([]);
  const callsAfterScoring = cliCalls();
  writeFileSync(grader, "export default () => ({ pass: false, score: 0, reason: 'stricter grader' });\n");
  const regraded = await runProbe(['--regrade'], { FAKE_CLI_EXIT: '1' });
  const [original = '', folder = ''] = probeFolders();
  regrade = { scored, regraded, original, folder, callsAfterScoring, callsAfterRegrade: cliCalls() };
}, SETUP_TIMEOUT_MILLISECONDS);
afterAll(() => {
  rmSync(probeRepo, { recursive: true, force: true });
});

describe('failure cases', () => {
  it('refuses when no run exists to re-grade, and names the command that makes one', async () => {
    // ARRANGE
    const refusal = 'hold promptfoo.json; run `hancrafted evals <skill>` first';

    // ACT
    const attempt = await runProbe(['--regrade'], {}, emptySkill);

    // ASSERT
    expect(attempt.code).toBe(1);
    expect(attempt.stderr).toContain(refusal);
  });

  it('refuses an unknown EVALS_JUDGE_AGENT at start and leaves no results folder', async () => {
    // ARRANGE
    const refusal = 'EVALS_JUDGE_AGENT takes claude or copilot, got gemini';

    // ACT
    const attempt = await runProbe([], { EVALS_JUDGE_AGENT: 'gemini' }, emptySkill);

    // ASSERT
    expect(attempt.code).toBe(1);
    expect(attempt.stderr).toContain(refusal);
    expect(existsSync(path.join(emptySkillFolder, 'results'))).toBe(false);
  });

  it('names the ref it cannot find', async () => {
    // ARRANGE
    const refusal = "cannot find the ref 'nosuchref'";

    // ACT
    const attempt = await runProbe(['--ref', 'nosuchref'], {}, emptySkill);

    // ASSERT
    expect(attempt.code).toBe(1);
    expect(attempt.stderr).toContain(refusal);
  });

  it('fails when a case fails, so a run is a real check', async () => {
    // ARRANGE
    const reply = 'nothing useful';

    // ACT
    const run = await hancrafted(['evals', 'fake-cli', '--repo', probeRepo], {
      cwd: repoRoot,
      variables: { ...childEnvironment, FAKE_CLI_REPLY: reply },
    });

    // ASSERT
    expect(run.code, run.stdout + run.stderr).toBe(ROWS_FAILED);
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    const failed: Row[] = saved.results.results.filter((row: { success: boolean }) => !row.success);
    const stored = JSON.parse(readFileSync(path.join(results, folder, 'traces.json'), 'utf8'));
    expect(failed).toHaveLength(1);
    expect(stored.spans.map((span: StoredSpan) => span.traceId)).toContain(failed[0]?.traceId);
  });

  it('fails a run whose filters select no row, so a typo in a filter cannot read as a pass', async () => {
    // ARRANGE
    const filter = ['--', '--filter-metadata', 'id=NO-SUCH-CASE'];
    const refusal = 'no row ran';

    // ACT
    const run = await hancrafted(['evals', 'fake-cli', '--repo', probeRepo, ...filter], {
      cwd: repoRoot,
      variables: childEnvironment,
    });

    // ASSERT
    expect(run.code, run.stdout + run.stderr).toBe(ROWS_FAILED);
    expect(run.stderr).toContain(refusal);
  });

  it('errors the row of a run whose CLI exits non-zero, so a negative grader cannot pass on nothing', async () => {
    // ARRANGE
    const expectedStats = { successes: 0, errors: 2 };

    // ACT
    const run = await hancrafted(['evals', 'fake-cli', '--repo', probeRepo], {
      cwd: repoRoot,
      variables: { ...childEnvironment, FAKE_CLI_EXIT: '1' },
    });

    // ASSERT
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject(expectedStats);
    expect(JSON.stringify(saved.results.results)).toContain('run failed: exit 1');
    expect(run.code, run.stdout + run.stderr).not.toBe(0);
  });
});

describe('success cases', () => {
  it('passes without EVALS_LIVE and writes the run under results/<timestamp>-<run id>/', async () => {
    // ARRANGE
    const expectedStats = { successes: 2, failures: 0, errors: 0 };

    // ACT
    const run = await hancrafted(['evals', 'fake-cli', '--repo', probeRepo], {
      cwd: repoRoot,
      variables: childEnvironment,
    });

    // ASSERT
    expect(run.code, run.stdout + run.stderr).toBe(0);
    const folder = created().at(-1);
    expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/);
    const saved = JSON.parse(readFileSync(path.join(results, folder ?? '', 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject(expectedStats);
    const report = readFileSync(path.join(results, folder ?? '', 'report.md'), 'utf8');
    expect(report).toContain('| fake | ECHO01 · note-seen');
    expect(report).toContain('pass@1 yes | pass^1 yes');
    expect(run.stdout).toContain('# Pass report');
  });

  it('stores each row trace in traces.json, matched by traceId, with the CLI spans under the provider span and tagged with the run id', async () => {
    // ARRANGE
    const runIdPattern = /-([0-9a-f]{8})$/;

    // ACT
    const run = await hancrafted(['evals', 'fake-cli', '--repo', probeRepo], {
      cwd: repoRoot,
      variables: childEnvironment,
    });

    // ASSERT
    expect(run.code, run.stdout + run.stderr).toBe(0);
    const folder = created().at(-1) ?? '';
    const runId = runIdPattern.exec(folder)?.[1];
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    const rows: Row[] = saved.results.results;
    const stored = JSON.parse(readFileSync(path.join(results, folder, 'traces.json'), 'utf8'));
    const spans: StoredSpan[] = stored.spans;
    expect(stored.runId).toBe(runId);
    expect(rows).not.toHaveLength(0);
    for (const row of rows) {
      const rowSpans = spans.filter((span) => span.traceId === row.traceId);
      const provider = rowSpans.find((span) => span.attributes['promptfoo.span.role'] === 'target');
      const cli = rowSpans.filter((span) => span.attributes['eval.run_id'] === runId);
      expect(provider, 'the row has a promptfoo provider span').toBeDefined();
      expect(cli.length).toBeGreaterThanOrEqual(1);
      expect(cli.map((span) => span.parentSpanId)).toEqual(cli.map(() => provider?.spanId));
    }
  });

  it('re-scores the last run after a grader change without calling the CLI, and marks its rows', () => {
    // ARRANGE
    const { scored, regraded, original, folder, callsAfterScoring, callsAfterRegrade } = regrade;
    expect(scored.code, scored.stdout + scored.stderr).toBe(0);

    // ACT
    const output = probeSaved(folder);

    // ASSERT
    expect(regraded.code, regraded.stdout + regraded.stderr).toBe(ROWS_FAILED);
    expect(callsAfterScoring).toBe(1);
    expect(callsAfterRegrade).toBe(callsAfterScoring);
    expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/);
    expect(output.results.stats).toMatchObject({ successes: 0, failures: 1, errors: 0 });
    const [row] = output.results.results;
    expect(JSON.stringify(row.gradingResult)).toContain('stricter grader');
    expect(row.response.metadata.regradedFrom).toBe(original);
    expect(row.response.output).toBe(probeSaved(original).results.results[0].response.output);
    expect(output.config.tags).toMatchObject({ regradedFrom: original });
  });

  it('re-grades every repeat of a case on its own stored output', async () => {
    // ARRANGE
    const repeats = 3;
    const standIn = path.join(probeRepo, 'copilot-stand-in.sh');
    const reply = '{"type":"assistant.message","data":{"content":"reply of process %s"}}';
    const end = '{"type":"result","exitCode":0}';
    writeFileSync(standIn, `#!/bin/bash\nprintf '${reply}\\n${end}\\n' "$$"\n`, { mode: 0o755 });
    const environment = { EVALS_COPILOT_BIN: standIn };
    const outputsOfLastRun = (): string[] => {
      const folder = readdirSync(path.join(copilotSkillFolder, 'results')).sort().at(-1) ?? '';
      const saved = readFileSync(path.join(copilotSkillFolder, 'results', folder, 'promptfoo.json'), 'utf8');
      const rows: { response: { output: string } }[] = JSON.parse(saved).results.results;
      return rows.map((row) => row.response.output).sort();
    };
    await runProbe(['--repeat', String(repeats)], environment, copilotSkill);
    const stored = outputsOfLastRun();
    expect(new Set(stored).size).toBe(repeats);

    // ACT
    await runProbe(['--regrade', '--repeat', String(repeats)], environment, copilotSkill);

    // ASSERT
    expect(outputsOfLastRun()).toEqual(stored);
  });
});

describe('edge cases', () => {
  it('builds its probe suites outside the checked-in suites folder, so a scan of that folder meanwhile sees only checked-in suites', () => {
    // ARRANGE
    const expected = suitesBefore;

    // ACT
    const during = suitesNow();

    // ASSERT
    expect(during).toEqual(expected);
  });

  it('stores no CLI spans for a re-grade, which called none', () => {
    // ARRANGE
    const { folder } = regrade;
    const runId = folder.slice(-8);
    const stored = JSON.parse(readFileSync(path.join(probeResults, folder, 'traces.json'), 'utf8'));

    // ACT
    const fromCli = stored.spans.filter(
      (span: { attributes: Record<string, unknown> }) => span.attributes['eval.run_id'] === runId,
    );

    // ASSERT
    expect(fromCli).toHaveLength(0);
  });

  it('keeps the cache off without --regrade, so every scored run calls the CLI', async () => {
    // ARRANGE
    const before = cliCalls();
    const scoredRuns = 2;

    // ACT
    for (let run = 0; run < scoredRuns; run += 1) await runProbe([]);

    // ASSERT
    expect(cliCalls()).toBe(before + scoredRuns);
  });

  it('warns, naming the dirty files and that HEAD is graded, then still runs the eval without --ref', async () => {
    // ARRANGE
    const dirty = path.join(probeRepo, 'skills', skill, 'SKILL.md');
    mkdirSync(path.dirname(dirty), { recursive: true });
    writeFileSync(dirty, 'an edit that is not committed\n');

    // ACT
    const run = await runProbe([]);
    rmSync(path.dirname(dirty), { recursive: true });

    // ASSERT
    expect(run.stdout).toContain('results in');
    expect(run.stderr).toContain(`skills/${skill} has uncommitted changes: skills/${skill}/SKILL.md`);
    expect(run.stderr).toContain('grades the committed HEAD');
  });

  it('says on stderr and in report.md that --trace-content puts prompt, response and tool content in the traces', async () => {
    // ARRANGE
    const notice = 'trace content is on';
    const note = 'Traces for this run contain prompt, response and tool content (--trace-content).';

    // ACT
    const run = await runProbe(['--trace-content']);

    // ASSERT
    expect(run.stderr).toContain(notice);
    const folder = probeFolders().at(-1) ?? '';
    expect(readFileSync(path.join(probeResults, folder, 'report.md'), 'utf8')).toContain(note);
    expect(JSON.parse(readFileSync(path.join(probeResults, folder, 'run.json'), 'utf8'))).toMatchObject({
      traceContent: true,
    });
  });

  it('says nothing about trace content, and records it off, without --trace-content', async () => {
    // ARRANGE
    const notice = 'trace content';

    // ACT
    const run = await runProbe([]);

    // ASSERT
    expect(run.stderr).not.toContain(notice);
    const folder = probeFolders().at(-1) ?? '';
    expect(readFileSync(path.join(probeResults, folder, 'report.md'), 'utf8')).not.toContain('--trace-content');
    expect(JSON.parse(readFileSync(path.join(probeResults, folder, 'run.json'), 'utf8'))).toMatchObject({
      traceContent: false,
    });
  });

  it('hands the child launched through the shim the trace-content flag, and withholds it without the flag', async () => {
    // ARRANGE
    const withFlag = ['--trace-content'];

    // ACT
    await runProbe(withFlag);
    const asked = lastInvocation()[TRACE_CONTENT_FIELD];
    await runProbe([]);
    const notAsked = lastInvocation()[TRACE_CONTENT_FIELD];

    // ASSERT
    expect(asked).toBe('1');
    expect(notAsked).toBe('0');
  });

  it('drops the grader reason from traces.json without --trace-content, and keeps it with the flag', async () => {
    // ARRANGE
    const explanation = 'gen_ai.evaluation.explanation';
    const explained = (folder: string): number =>
      JSON.parse(readFileSync(path.join(probeResults, folder, 'traces.json'), 'utf8')).spans.filter(
        (span: StoredSpan) => explanation in span.attributes,
      ).length;

    // ACT
    await runProbe([]);
    const without = explained(probeFolders().at(-1) ?? '');
    await runProbe(['--trace-content']);
    const withContent = explained(probeFolders().at(-1) ?? '');

    // ASSERT
    expect(without).toBe(0);
    expect(withContent).toBeGreaterThan(0);
  });

  it('does not announce trace content for a run that fails on a bad ref', async () => {
    // ARRANGE
    const notice = 'trace content is on';

    // ACT
    const attempt = await runProbe(['--trace-content', '--ref', 'nosuchref'], {}, emptySkill);

    // ASSERT
    expect(attempt.code).toBe(1);
    expect(attempt.stderr).toContain("cannot find the ref 'nosuchref'");
    expect(attempt.stderr).not.toContain(notice);
  });

  it('warns on stderr and in report.md when Copilot settings capture content without --trace-content, and says nothing with the flag', async () => {
    // ARRANGE
    const copilotHome = path.join(probeRepo, 'copilot-home');
    mkdirSync(copilotHome, { recursive: true });
    writeFileSync(path.join(copilotHome, 'settings.json'), JSON.stringify({ telemetry: { captureContent: true } }));
    const copilotEnvironment = { COPILOT_HOME: copilotHome, EVALS_COPILOT_BIN: '/usr/bin/true' };

    // ACT
    const quiet = await runProbe([], copilotEnvironment, copilotSkill);
    const quietFolder = readdirSync(path.join(copilotSkillFolder, 'results')).at(-1) ?? '';
    const asked = await runProbe(['--trace-content'], copilotEnvironment, copilotSkill);

    // ASSERT
    expect(quiet.stderr).toContain(path.join(copilotHome, 'settings.json'));
    expect(quiet.stderr).toContain('telemetry.captureContent');
    expect(readFileSync(path.join(copilotSkillFolder, 'results', quietFolder, 'report.md'), 'utf8')).toContain(
      'telemetry.captureContent',
    );
    expect(asked.stderr).not.toContain('telemetry.captureContent');
  });

  it('says nothing about Copilot settings for a run with no Copilot agent', async () => {
    // ARRANGE
    const copilotHome = path.join(probeRepo, 'copilot-home');
    mkdirSync(copilotHome, { recursive: true });
    writeFileSync(path.join(copilotHome, 'settings.json'), JSON.stringify({ telemetry: { captureContent: true } }));

    // ACT
    const run = await runProbe([], { COPILOT_HOME: copilotHome });

    // ASSERT
    expect(run.stderr).not.toContain('telemetry.captureContent');
  });

  it('stays quiet when the skill folder is clean', async () => {
    // ARRANGE
    const expected = 'uncommitted changes';

    // ACT
    const run = await runProbe([]);

    // ASSERT
    expect(run.stderr).not.toContain(expected);
  });

  it('stays quiet when --ref names the ref to grade', async () => {
    // ARRANGE
    const dirty = path.join(probeRepo, 'skills', skill, 'SKILL.md');
    mkdirSync(path.dirname(dirty), { recursive: true });
    writeFileSync(dirty, 'an edit that is not committed\n');

    // ACT
    const run = await runProbe(['--ref', 'HEAD~0']);
    rmSync(path.dirname(dirty), { recursive: true });

    // ASSERT
    expect(run.stderr).not.toContain('uncommitted changes');
  });
});
