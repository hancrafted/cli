import type { AbsolutePath, ExitCode, InterruptSignal, Io, Ports } from '@hancrafted/kernel';
import { ancestors, assetId, inside, relativeTo, under } from '../absolute.pure.ts';
import { isGitVariable } from '../git-environment.ts';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { resultsFolder, type RunFolder } from '../results-folder.ts';
import type { RunRow } from '../run-rows.types.ts';
import type { AgentSettings } from '../settings.types.ts';
import { binaryFor } from './agent-choice.ts';
import type { Args } from './cli-args.pure.ts';
import { capturingKeys, captureWarning, unreadableSettingsWarning } from '../copilot-capture.pure.ts';
import { dirtySkillWarning } from './dirty-skill.pure.ts';
import { prepareConfig } from './run-config.pure.ts';
import { readRun } from './results-reader.ts';
import type { RunContext } from './shim-protocol.pure.ts';
import { withoutGraderExplanations } from './spans.pure.ts';

export type RunPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'>;

const SHIM_ASSETS = {
  'provider.mjs': assetId('packages/eval/assets/provider.mjs'),
  'judge.mjs': assetId('packages/eval/assets/judge.mjs'),
  'exchange.mjs': assetId('packages/eval/assets/exchange.mjs'),
} as const;

const RUN_FILE = 'run.json';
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
  const skillFolder = under(repo, 'evals/skills', args.skill);
  const config = under(skillFolder, 'promptfooconfig.yaml');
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

function findPromptfoo(ports: RunPorts, repo: AbsolutePath): AbsolutePath {
  const found = ancestors(repo)
    .map((folder) => ports.proc.which('promptfoo', folder))
    .find((candidate) => candidate !== undefined);
  if (found === undefined)
    throw new Error(`promptfoo is not installed for ${repo}; add it to the project's dependencies`);
  return found;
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
  readonly transient: AbsolutePath;
  readonly copilotCapture: readonly string[];
  readonly warnings: readonly string[];
}

interface CopilotSettingsCheck {
  readonly keys: readonly string[];
  readonly warnings: readonly string[];
}

function copilotSettingsFile(ports: RunPorts): AbsolutePath | undefined {
  const { COPILOT_HOME: copilotHome, HOME: home } = ports.machine.variables;
  const folder = copilotHome ?? (home === undefined ? undefined : under(home as AbsolutePath, '.copilot'));
  return folder === undefined ? undefined : under(folder as AbsolutePath, 'settings.json');
}

function checkCopilotSettings(ports: RunPorts, file: AbsolutePath): CopilotSettingsCheck {
  const read = ports.fs.read(file);
  if (read.kind === 'missing') return { keys: [], warnings: [] };
  const keys = read.kind === 'text' ? capturingKeys(read.text) : undefined;
  if (keys === undefined) return { keys: [], warnings: [unreadableSettingsWarning(file)] };
  return { keys, warnings: keys.length > 0 ? [captureWarning(file, keys)] : [] };
}

function copilotSettingsCheck(ports: RunPorts, agents: readonly string[], args: Args): CopilotSettingsCheck {
  const file = args.traceContent || !agents.includes('copilot') ? undefined : copilotSettingsFile(ports);
  return file === undefined ? { keys: [], warnings: [] } : checkCopilotSettings(ports, file);
}

async function prepare(surroundings: Surroundings, args: Args): Promise<Prepared> {
  const { ports, io, cwd, settings } = surroundings;
  const target = targetOf(ports, cwd, args);
  const results = resultsFolder(ports.fs, target.skillFolder);
  const regradeFrom = args.regrade ? results.latestRun() : undefined;
  const sha = await commitOf(ports, target.repo, args.ref);
  await warnWhenDirty(surroundings, target, args);
  const runId = ports.machine.randomId().slice(0, 8);
  const receiverPort = await ports.machine.freeLoopbackPort();
  const run = results.createRun(new Date(ports.clock.now()), runId);
  io.out(`${args.skill} at ${args.ref} (${sha.slice(0, 7)}), results in ${relativeTo(target.repo, run.path)}\n`);
  const context = {
    repo: target.repo,
    skillFolder: target.skillFolder,
    ref: sha,
    runId,
    receiverPort,
    traceContent: args.traceContent,
    ...(regradeFrom === undefined ? {} : { regradeFrom: regradeFrom.promptfoo }),
    self: ports.proc.self,
  };
  const configText = ports.fs.read(target.config);
  if (configText.kind !== 'text') throw new Error(`cannot read ${target.config}`);
  const prepared = prepareConfig(configText.text, { shims: writeShims(ports, run, context), receiverPort });
  for (const agent of prepared.agents) binaryFor(agent, settings);
  const transient = under(target.skillFolder, `promptfooconfig.run-${runId}.yaml`);
  ports.fs.write(transient, prepared.text);
  const copilot = copilotSettingsCheck(ports, prepared.agents, args);
  return { target, run, regradeFrom, sha, transient, copilotCapture: copilot.keys, warnings: copilot.warnings };
}

function runEnvironment(ports: RunPorts, repo: AbsolutePath) {
  return ports.machine.baseEnvironment(
    {
      PROMPTFOO_CONFIG_DIR: under(repo, 'evals/.promptfoo/db'),
      PROMPTFOO_DISABLE_TELEMETRY: '1',
      PROMPTFOO_DISABLE_UPDATE: '1',
      PROMPTFOO_CACHE_ENABLED: 'false',
    },
    isGitVariable,
  );
}

async function execute(surroundings: Surroundings, args: Args, prepared: Prepared) {
  const { ports, io } = surroundings;
  const { target, run, regradeFrom, transient } = prepared;
  const promptfoo = await ports.proc.run({
    command: findPromptfoo(ports, target.repo),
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
  if (ports.fs.kindOf(run.promptfoo, true) === 'file') {
    const record = readRun(ports.fs, run.promptfoo);
    storeReport(surroundings, run, {
      rows: record.rows,
      traceContent: args.traceContent,
      copilotCapture: prepared.copilotCapture,
    });
    run.writeTraces(args.traceContent ? record.spans : withoutGraderExplanations(record.spans));
    io.out(`${record.spans.length} spans in ${relativeTo(surroundings.cwd, run.traces)}\n`);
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
