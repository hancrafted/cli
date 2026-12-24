import type { AbsolutePath, ExitCode, InterruptSignal, Io, Ports } from '@hancrafted/kernel';
import { inside, relativeTo, under } from '../absolute.pure.ts';
import type { Comparison } from '../comparison.types.ts';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { resultsFolder, type ResultsFolder, type RunFolder, type StoredRun } from '../results-folder.ts';
import type { RunRow } from '../run-rows.types.ts';
import type { AgentSettings } from '../settings.types.ts';
import type { Args } from './cli-args.pure.ts';
import { comparisonsOf } from './comparisons.pure.ts';
import { exitCodeOf } from './exit-code.pure.ts';
import type { JudgeAgentName } from './judge-config.pure.ts';
import { checkTooling, evalEnvironment } from './tooling-check.ts';
import { prepareConfig } from './run-config.pure.ts';
import { readRun } from './results-reader.ts';
import { withoutGraderExplanations } from './spans.pure.ts';
import { commitOf, warnWhenDirty } from './repository.ts';
import { writeShims } from './shims.ts';
import { CONFIG_FILE, suiteFolderIn } from './suite-folder.ts';
import type { CliChoice } from '../variant.types.ts';

export type RunPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'>;

const EXIT_ON_SIGNAL: Readonly<Record<InterruptSignal, ExitCode>> = { SIGINT: 130, SIGTERM: 143 };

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
  if (ports.fs.kindOf(config, true) !== 'file') throw new Error(`no ${relativeTo(repo, config)} in ${repo}`);
  return { repo, skillFolder, config };
}

function storeReport(
  surroundings: Surroundings,
  run: RunFolder,
  report: Pick<Prepared, 'comparisons' | 'sha' | 'agents' | 'judges' | 'copilotCapture'> & {
    rows: RunRow[];
    traceContent: boolean;
  },
): void {
  const markdown = reportMarkdown(passReport(report.rows), {
    testedCommit: report.sha,
    agents: report.agents,
    judges: report.judges,
    comparison: { rows: report.rows, comparisons: report.comparisons },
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
  readonly agents: readonly CliChoice[];
  readonly judges: readonly CliChoice[];
  readonly target: Target;
  readonly run: RunFolder;
  readonly regradeFrom: RunFolder | undefined;
  readonly sha: string;
  readonly promptfoo: AbsolutePath;
  readonly transient: AbsolutePath;
  readonly copilotCapture: readonly string[];
  readonly warnings: readonly string[];
  readonly comparisons: readonly Comparison[];
}

interface Regraded extends StoredRun {
  readonly folder: RunFolder;
}

async function gradedCommit(
  ports: RunPorts,
  repo: AbsolutePath,
  { args, regraded }: { args: Args; regraded: Regraded | undefined },
): Promise<{ sha: string; name: string }> {
  if (regraded === undefined) return { sha: await commitOf(ports, repo, args.ref), name: args.ref };
  return { sha: regraded.testedCommit, name: `the commit of ${regraded.folder.name}` };
}

function readConfig(ports: RunPorts, target: Target, variant: string | undefined) {
  const source = ports.fs.read(target.config);
  if (source.kind !== 'text') throw new Error(`cannot read ${target.config}`);
  const { providers, judges, declaresVariants } = prepareConfig(source.text, {
    shims: { provider: '', judge: '', baselineCases: '' },
    receiverPort: 0,
    variant,
  });
  return { source: source.text, variant, providers, judges, declaresVariants, ...comparisonsOf(providers) };
}

const choiceOf = ({ agent, model, effort }: CliChoice): CliChoice => ({ agent, model, effort });

function latestRunIn(results: ResultsFolder, args: Args): Regraded | undefined {
  if (!args.regrade) return undefined;
  const folder = results.latestRun();
  return { folder, ...folder.stored() };
}

interface Graded {
  readonly args: Args;
  readonly target: Target;
  readonly configured: ReturnType<typeof readConfig>;
  readonly regraded: Regraded | undefined;
  readonly sha: string;
  readonly agents: readonly CliChoice[];
  readonly judgeAgent: JudgeAgentName;
}

async function writeRun(surroundings: Surroundings, results: ResultsFolder, graded: Graded & { name: string }) {
  const { ports, io } = surroundings;
  const { args, target, configured, regraded, sha, agents, judgeAgent, name } = graded;
  const runId = ports.machine.randomId().slice(0, 8);
  const receiverPort = await ports.machine.freeLoopbackPort();
  const run = results.createRun(new Date(ports.clock.now()), runId);
  io.out(`${args.skill} at ${name} (${sha.slice(0, 7)}), results in ${relativeTo(target.repo, run.path)}\n`);
  const context = {
    repo: target.repo,
    skillFolder: target.skillFolder,
    ref: sha,
    runId,
    receiverPort,
    traceContent: args.traceContent,
    judgeAgent,
    ...(regraded === undefined ? {} : { regradeFrom: regraded.folder.promptfoo }),
    ...(configured.variant === undefined ? {} : { variant: configured.variant }),
    agents,
    self: ports.proc.self,
    withPrinciple: configured.withPrinciple,
  };
  const prepared = prepareConfig(configured.source, {
    shims: writeShims(ports, run, context),
    receiverPort,
    variant: configured.variant,
  });
  const transient = under(target.skillFolder, `promptfooconfig.run-${runId}.yaml`);
  ports.fs.write(transient, prepared.text);
  return { run, transient };
}

async function prepare(surroundings: Surroundings, args: Args): Promise<Prepared> {
  const { ports, cwd, settings } = surroundings;
  const target = targetOf(ports, cwd, args);
  const results = resultsFolder(ports.fs, target.skillFolder);
  const regraded = latestRunIn(results, args);
  const configured = readConfig(ports, target, regraded === undefined ? args.variant : regraded.variant);
  const tooling = await checkTooling(ports, settings, { repo: target.repo, providers: configured.providers, args });
  const { sha, name } = await gradedCommit(ports, target.repo, { args, regraded });
  if (args.ref === 'HEAD') {
    await warnWhenDirty(surroundings, target.repo, { skill: args.skill, providers: configured.providers });
  }
  const agents = regraded === undefined ? tooling.providers.map(choiceOf) : regraded.agents;
  const { judgeAgent } = tooling;
  const graded = { args, target, configured, regraded, sha, agents, judgeAgent, name };
  const written = await writeRun(surroundings, results, graded);
  const { comparisons } = configured;
  const judges = configured.judges.map((judge) => ({ agent: judgeAgent, ...judge }));
  const header = configured.declaresVariants ? { agents, judges } : { agents: [], judges: [] };
  return { target, regradeFrom: regraded?.folder, sha, comparisons, ...header, ...written, ...tooling };
}

const NO_ROWS =
  'no row ran: the filters passed to promptfoo selected no case, so this run checks nothing; check the --filter-* values\n';

function storeRun(surroundings: Surroundings, args: Args, prepared: Prepared): RunRow[] | undefined {
  const { ports, io, cwd } = surroundings;
  const { run } = prepared;
  if (ports.fs.kindOf(run.promptfoo, true) !== 'file') return undefined;
  const record = readRun(ports.fs, run.promptfoo);
  storeReport(surroundings, run, {
    ...prepared,
    rows: record.rows,
    traceContent: args.traceContent,
  });
  run.writeTraces(args.traceContent ? record.spans : withoutGraderExplanations(record.spans));
  io.out(`${record.spans.length} spans in ${relativeTo(cwd, run.traces)}\n`);
  return record.rows;
}

async function execute(surroundings: Surroundings, args: Args, prepared: Prepared) {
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
    environment: evalEnvironment(ports, target.repo, prepared.comparisons.length > 0),
    output: 'inherit',
  });
  const rows = storeRun(surroundings, args, prepared);
  if (rows?.length === 0) {
    io.err(NO_ROWS);
    return 1;
  }
  return exitCodeOf({ code: promptfoo.code, rows, comparisons: prepared.comparisons });
}

const TRACE_CONTENT_NOTICE = "trace content is on: this run's traces will contain prompt, response and tool content\n";

export async function runEval(surroundings: Surroundings, args: Args): Promise<ExitCode> {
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
    const code = await execute(surroundings, args, prepared);
    if (interruptedBy !== undefined) return EXIT_ON_SIGNAL[interruptedBy];
    return code;
  } finally {
    stop();
    fs.remove(prepared.transient);
  }
}
