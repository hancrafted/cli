import type { AbsolutePath, AgentHarness, InterruptSignal, Io, Outcome, Ports } from '@hancrafted/kernel';
import { assetId, inside, relativeTo, under } from '../absolute.pure.ts';
import { isGitVariable } from '../git-environment.ts';
import { InvalidCall } from '../invalid-call.pure.ts';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { resultsFolder, type RunFolder } from '../results-folder.ts';
import type { RunRow } from '../run-rows.types.ts';
import type { AgentSettings } from '../settings.types.ts';
import type { Args } from './cli-args.pure.ts';
import { dirtySkillWarning } from './dirty-skill.pure.ts';
import { checkTooling, runEnvironment } from './tooling-check.ts';
import { prepareConfig } from './run-config.pure.ts';
import { readRun } from './results-reader.ts';
import type { RunContext } from './shim-protocol.pure.ts';
import { withoutGraderExplanations } from './spans.pure.ts';
import { CONFIG_FILE } from './suite-folder.pure.ts';
import { suiteFolderIn } from './suite-folder.ts';

export type RunPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'> & {
  readonly agentHarness: AgentHarness;
};

const SHIM_ASSETS = {
  'provider.mjs': assetId('packages/evals/assets/provider.mjs'),
  'judge.mjs': assetId('packages/evals/assets/judge.mjs'),
  'exchange.mjs': assetId('packages/evals/assets/exchange.mjs'),
} as const;

const RUN_FILE = 'run.json';
const OUTCOME_ON_SIGNAL: Readonly<Record<InterruptSignal, Outcome>> = { SIGINT: 'interrupted', SIGTERM: 'terminated' };

export interface Surroundings {
  readonly ports: RunPorts;
  readonly io: Io;
  readonly cwd: AbsolutePath;
  readonly settings: AgentSettings;
}

interface Target {
  readonly repo: AbsolutePath;
  readonly skillFolder: AbsolutePath;
  readonly config: AbsolutePath;
}

function targetOf(ports: RunPorts, cwd: AbsolutePath, args: Args): Target {
  const repo = inside(cwd, args.repo ?? '.');
  const skillFolder = suiteFolderIn(ports.fs, repo, args.skill);
  const config = under(skillFolder, CONFIG_FILE);
  if (ports.fs.kindOf(config, true) !== 'file') throw new InvalidCall(`no ${relativeTo(repo, config)} in ${repo}`);
  return { repo, skillFolder, config };
}

class GitRefused extends Error {}

async function git(ports: RunPorts, repo: AbsolutePath, args: readonly string[]): Promise<string> {
  const result = await ports.proc.run({
    command: 'git',
    args: ['-C', repo, ...args],
    cwd: repo,
    environment: ports.machine.baseEnvironment({}, isGitVariable),
    output: 'capture',
  });
  if (result.code !== 0)
    throw new GitRefused(result.stderr.trim() || `git ${args.join(' ')} exited with ${result.code}`);
  return result.stdout.trim();
}

async function commitOf(ports: RunPorts, repo: AbsolutePath, ref: string): Promise<string> {
  try {
    return await git(ports, repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  } catch (error) {
    if (!(error instanceof GitRefused)) throw error;
    throw new InvalidCall(`cannot find the ref '${ref}' in ${repo}; name a branch, tag or commit with --ref`);
  }
}

async function dirtySkillFiles(ports: RunPorts, repo: AbsolutePath, skill: string): Promise<string[]> {
  const folder = `skills/${skill}`;
  const changed = await git(ports, repo, ['diff', '--name-only', 'HEAD', '--', folder]);
  const untracked = await git(ports, repo, ['ls-files', '--others', '--exclude-standard', '--', folder]);
  return [...changed.split('\n'), ...untracked.split('\n')].filter((name) => name !== '');
}

async function warnWhenDirty(surroundings: Surroundings, target: Target, args: Args): Promise<void> {
  if (args.ref !== 'HEAD') return;
  const files = await dirtySkillFiles(surroundings.ports, target.repo, args.skill);
  const warning = dirtySkillWarning(args.skill, files);
  if (warning !== undefined) surroundings.io.err(warning);
}

function writeShims(ports: RunPorts, run: RunFolder, context: RunContext): { provider: string; judge: string } {
  for (const [name, id] of Object.entries(SHIM_ASSETS)) ports.fs.write(under(run.path, name), ports.assets.text(id));
  ports.fs.write(under(run.path, RUN_FILE), `${JSON.stringify(context, null, 2)}\n`);
  return { provider: under(run.path, 'provider.mjs'), judge: under(run.path, 'judge.mjs') };
}

function storeReport(
  surroundings: Surroundings,
  run: RunFolder,
  report: { rows: RunRow[]; traceContent: boolean; copilotCapture: readonly string[] },
): void {
  const markdown = reportMarkdown(passReport(report.rows), {
    traceContent: report.traceContent,
    copilotCapture: report.copilotCapture,
  });
  surroundings.ports.fs.write(run.report, markdown);
  surroundings.io.out(`\n${markdown}report in ${relativeTo(surroundings.cwd, run.report)}\n`);
}

function promptfooArguments(
  io: Io,
  run: { config: string; output: string; regradeFrom?: RunFolder; passthrough: readonly string[] },
): string[] {
  const base = ['eval', '--config', run.config, '--output', run.output];
  if (run.regradeFrom === undefined) return [...base, ...run.passthrough];
  io.out(`re-grading ${run.regradeFrom.name}: its outputs, no CLI call\n`);
  return [...base, '--tag', `regradedFrom=${run.regradeFrom.name}`, ...run.passthrough];
}

interface Prepared {
  readonly target: Target;
  readonly run: RunFolder;
  readonly regradeFrom: RunFolder | undefined;
  readonly sha: string;
  readonly promptfoo: AbsolutePath;
  readonly transient: AbsolutePath;
  readonly copilotCapture: readonly string[];
  readonly warnings: readonly string[];
}

function configTextOf(ports: RunPorts, { config }: Target): string {
  const read = ports.fs.read(config);
  if (read.kind !== 'text') throw new InvalidCall(`cannot read ${config}`);
  return read.text;
}

interface Scored {
  readonly sha: string;
  readonly runId: string;
  readonly receiverPort: number;
  readonly traceContent: boolean;
  readonly judgeAgent: string;
  readonly regradeFrom: RunFolder | undefined;
}

function runContextOf(ports: RunPorts, target: Target, { sha, regradeFrom, ...run }: Scored): RunContext {
  return {
    repo: target.repo,
    skillFolder: target.skillFolder,
    ref: sha,
    ...run,
    ...(regradeFrom === undefined ? {} : { regradeFrom: regradeFrom.promptfoo }),
    self: ports.proc.self,
  };
}

async function prepare(surroundings: Surroundings, args: Args): Promise<Prepared> {
  const { ports, io, cwd, settings } = surroundings;
  const { traits: traitsOf } = ports.agentHarness;
  const target = targetOf(ports, cwd, args);
  const configText = configTextOf(ports, target);
  const configured = prepareConfig(configText, { shims: { provider: '', judge: '' }, receiverPort: 0, traitsOf });
  const tooling = await checkTooling(ports, settings, { repo: target.repo, providers: configured.providers, args });
  const results = resultsFolder(ports.fs, target.skillFolder);
  const regradeFrom = args.regrade ? results.latestRun() : undefined;
  const sha = await commitOf(ports, target.repo, args.ref);
  await warnWhenDirty(surroundings, target, args);
  const runId = ports.machine.randomId().slice(0, 8);
  const receiverPort = await ports.machine.freeLoopbackPort();
  const run = results.createRun(new Date(ports.clock.now()), runId);
  io.out(`${args.skill} at ${args.ref} (${sha.slice(0, 7)}), results in ${relativeTo(target.repo, run.path)}\n`);
  const scored = { sha, runId, receiverPort, judgeAgent: tooling.judgeAgent, regradeFrom };
  const context = runContextOf(ports, target, { ...scored, traceContent: args.traceContent });
  const prepared = prepareConfig(configText, { shims: writeShims(ports, run, context), receiverPort, traitsOf });
  const transient = under(target.skillFolder, `promptfooconfig.run-${runId}.yaml`);
  ports.fs.write(transient, prepared.text);
  return { target, run, regradeFrom, sha, transient, ...tooling };
}

const NO_ROWS =
  'no row ran: the filters passed to promptfoo selected no case, so this run checks nothing; check the --filter-* values\n';

function storeRun(surroundings: Surroundings, args: Args, prepared: Prepared): number | undefined {
  const { ports, io, cwd } = surroundings;
  const { run } = prepared;
  if (ports.fs.kindOf(run.promptfoo, true) !== 'file') return undefined;
  const record = readRun(ports.fs, run.promptfoo);
  storeReport(surroundings, run, {
    rows: record.rows,
    traceContent: args.traceContent,
    copilotCapture: prepared.copilotCapture,
  });
  run.writeTraces(args.traceContent ? record.spans : withoutGraderExplanations(record.spans));
  io.out(`${record.spans.length} spans in ${relativeTo(cwd, run.traces)}\n`);
  return record.rows.length;
}

interface Ending {
  readonly outcome: Outcome;
  readonly problem: string;
}

const noResult = (code: number | null): string =>
  `promptfoo ${code === null ? 'was killed' : `ended with the exit code ${code}`} and wrote no result, so no case was judged; fix what its output names and run again\n`;

async function execute(surroundings: Surroundings, args: Args, prepared: Prepared): Promise<Ending> {
  const { ports, io } = surroundings;
  const { target, run, regradeFrom, transient } = prepared;
  const promptfoo = await ports.proc.run({
    command: prepared.promptfoo,
    args: promptfooArguments(io, {
      config: transient,
      output: run.promptfoo,
      regradeFrom,
      passthrough: args.passthrough,
    }),
    cwd: target.repo,
    environment: runEnvironment(ports, target.repo),
    output: 'inherit',
  });
  const passed = promptfoo.code === 0;
  const rows = storeRun(surroundings, args, prepared);
  if (rows === 0) return { outcome: 'answeredNo', problem: NO_ROWS };
  if (rows === undefined && !passed) return { outcome: 'environmentFailed', problem: noResult(promptfoo.code) };
  return { outcome: passed ? 'succeeded' : 'answeredNo', problem: '' };
}

const TRACE_CONTENT_NOTICE = "trace content is on: this run's traces will contain prompt, response and tool content\n";

export async function runEval(surroundings: Surroundings, args: Args): Promise<Outcome> {
  const { fs, machine } = surroundings.ports;
  const prepared = await prepare(surroundings, args);
  if (args.traceContent) surroundings.io.err(TRACE_CONTENT_NOTICE);
  for (const warning of prepared.warnings) surroundings.io.err(warning);
  let interruptedBy: InterruptSignal | undefined;
  const stop = machine.onInterrupt((signal) => {
    interruptedBy = signal;
    fs.remove(prepared.transient);
    stop();
  });
  try {
    const { outcome, problem } = await execute(surroundings, args, prepared);
    if (interruptedBy !== undefined) return OUTCOME_ON_SIGNAL[interruptedBy];
    if (problem !== '') surroundings.io.err(problem);
    return outcome;
  } finally {
    stop();
    fs.remove(prepared.transient);
  }
}
