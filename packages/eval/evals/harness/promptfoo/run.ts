import type { AbsolutePath, ExitCode, InterruptSignal, Io, Ports } from '@hancrafted/kernel';
import { assetId, inside, relativeTo, under } from '../absolute.pure.ts';
import { isGitVariable } from '../git-environment.ts';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { resultsFolder, RUN_FILE, type RunFolder } from '../results-folder.ts';
import type { RunRow } from '../run-rows.types.ts';
import type { AgentSettings } from '../settings.types.ts';
import type { Args } from './cli-args.pure.ts';
import { dirtySkillWarning, watchedFolders } from './dirty-skill.pure.ts';
import { checkTooling, runEnvironment } from './tooling-check.ts';
import { type ConfiguredProvider, prepareConfig } from './run-config.pure.ts';
import { readRun } from './results-reader.ts';
import type { RunContext } from './shim-protocol.pure.ts';
import { withoutGraderExplanations } from './spans.pure.ts';
import { CONFIG_FILE, suiteFolderIn } from './suite-folder.ts';

export type RunPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'>;

const SHIM_ASSETS = {
  'provider.mjs': assetId('packages/eval/assets/provider.mjs'),
  'judge.mjs': assetId('packages/eval/assets/judge.mjs'),
  'exchange.mjs': assetId('packages/eval/assets/exchange.mjs'),
} as const;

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

async function git(ports: RunPorts, repo: AbsolutePath, args: readonly string[]): Promise<string> {
  const result = await ports.proc.run({
    command: 'git',
    args: ['-C', repo, ...args],
    cwd: repo,
    environment: ports.machine.baseEnvironment({}, isGitVariable),
    output: 'capture',
  });
  if (result.code !== 0) throw new Error(result.stderr.trim() || `git ${args.join(' ')} exited with ${result.code}`);
  return result.stdout.trim();
}

async function commitOf(ports: RunPorts, repo: AbsolutePath, ref: string): Promise<string> {
  try {
    return await git(ports, repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  } catch {
    throw new Error(`cannot find the ref '${ref}' in ${repo}; name a branch, tag or commit with --ref`);
  }
}

async function dirtySkillFiles(ports: RunPorts, repo: AbsolutePath, pathspec: string): Promise<string[]> {
  const changed = await git(ports, repo, ['diff', '--name-only', 'HEAD', '--', pathspec]);
  const untracked = await git(ports, repo, [
    'ls-files',
    '--full-name',
    '--others',
    '--exclude-standard',
    '--',
    pathspec,
  ]);
  return [...changed.split('\n'), ...untracked.split('\n')].filter((name) => name !== '');
}

async function warnWhenDirty(
  surroundings: Surroundings,
  target: Target,
  run: { args: Args; providers: readonly ConfiguredProvider[] },
): Promise<void> {
  if (run.args.ref !== 'HEAD') return;
  for (const { folder, pathspec } of watchedFolders(run.args.skill, run.providers)) {
    const files = await dirtySkillFiles(surroundings.ports, target.repo, pathspec);
    const warning = dirtySkillWarning(folder, files);
    if (warning !== undefined) surroundings.io.err(warning);
  }
}

function writeShims(ports: RunPorts, run: RunFolder, context: RunContext): { provider: string; judge: string } {
  for (const [name, id] of Object.entries(SHIM_ASSETS)) ports.fs.write(under(run.path, name), ports.assets.text(id));
  ports.fs.write(under(run.path, RUN_FILE), `${JSON.stringify(context, null, 2)}\n`);
  return { provider: under(run.path, 'provider.mjs'), judge: under(run.path, 'judge.mjs') };
}

function storeReport(
  surroundings: Surroundings,
  run: RunFolder,
  report: { rows: RunRow[]; testedCommit: string; traceContent: boolean; copilotCapture: readonly string[] },
): void {
  const markdown = reportMarkdown(passReport(report.rows), {
    testedCommit: report.testedCommit,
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

async function gradedCommit(
  ports: RunPorts,
  repo: AbsolutePath,
  { args, regradeFrom }: { args: Args; regradeFrom: RunFolder | undefined },
): Promise<{ sha: string; name: string }> {
  if (regradeFrom === undefined) return { sha: await commitOf(ports, repo, args.ref), name: args.ref };
  return { sha: regradeFrom.testedCommit(), name: `the commit of ${regradeFrom.name}` };
}

function configTextOf(ports: RunPorts, { config }: Target): string {
  const read = ports.fs.read(config);
  if (read.kind !== 'text') throw new Error(`cannot read ${config}`);
  return read.text;
}

async function prepare(surroundings: Surroundings, args: Args): Promise<Prepared> {
  const { ports, io, cwd, settings } = surroundings;
  const target = targetOf(ports, cwd, args);
  const configText = configTextOf(ports, target);
  const configured = prepareConfig(configText, { shims: { provider: '', judge: '' }, receiverPort: 0 });
  const tooling = await checkTooling(ports, settings, { repo: target.repo, providers: configured.providers, args });
  const results = resultsFolder(ports.fs, target.skillFolder);
  const regradeFrom = args.regrade ? results.latestRun() : undefined;
  const { sha, name } = await gradedCommit(ports, target.repo, { args, regradeFrom });
  await warnWhenDirty(surroundings, target, { args, providers: configured.providers });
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
    judgeAgent: tooling.judgeAgent,
    ...(regradeFrom === undefined ? {} : { regradeFrom: regradeFrom.promptfoo }),
    self: ports.proc.self,
  };
  const prepared = prepareConfig(configText, { shims: writeShims(ports, run, context), receiverPort });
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
    testedCommit: prepared.sha,
    traceContent: args.traceContent,
    copilotCapture: prepared.copilotCapture,
  });
  run.writeTraces(args.traceContent ? record.spans : withoutGraderExplanations(record.spans));
  io.out(`${record.spans.length} spans in ${relativeTo(cwd, run.traces)}\n`);
  return record.rows.length;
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
    environment: runEnvironment(ports, target.repo),
    output: 'inherit',
  });
  if (storeRun(surroundings, args, prepared) === 0) {
    io.err(NO_ROWS);
    return 1;
  }
  return promptfoo.code ?? 1;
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
    return code === 0 ? 0 : 1;
  } finally {
    stop();
    fs.remove(prepared.transient);
  }
}
