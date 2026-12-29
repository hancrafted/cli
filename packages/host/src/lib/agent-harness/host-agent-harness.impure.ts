import path from 'node:path';
import type {
  AbsolutePath,
  AgentAnswer,
  AgentLaunchSettings,
  AgentName,
  AgentQuestion,
  AgentReply,
  AgentHarness,
  AgentTask,
  AgentTrace,
  AgentTraits,
  AssetId,
  IsolatedRepositoryPlace,
} from '@hancrafted/kernel';
import { openIsolation } from '../isolation/isolation.impure.ts';
import type { IsolatedEnvironment, IsolatedPlace } from '../isolation/isolation.types.ts';
import type { AgentHarnessPorts, ArgsContext, CliResult, CliSpec, IsolatedLaunch, Launch } from './agent-cli.types.ts';
import { antigravitySpec } from './antigravity.pure.ts';
import { binaryFor, refusalFor } from './binary-choice.pure.ts';
import { claudeSpec } from './claude.pure.ts';
import { codexSpec } from './codex.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { exportEnvironment, receiverEndpoint } from './export-environment.pure.ts';
import { fakeSpec } from './fake.pure.ts';
import { runClaudeJudge, runCopilotJudge } from './judge.impure.ts';
import { launchCli } from './launcher.impure.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;
const ACCOUNT_TIMEOUT_MILLISECONDS = 60_000;
const FAKE_CLI_ASSET = 'packages/host/assets/fake-cli.sh' as AssetId;
const ISOLATION_DECISION = 'docs/decision-records/0003-which-agents-run-isolated.md';

const SPECS: Record<Exclude<AgentName, 'fake'>, CliSpec> = {
  claude: claudeSpec,
  copilot: copilotSpec,
  antigravity: antigravitySpec,
  codex: codexSpec,
};

const specOf = (agent: AgentName, fakeScript: () => string): CliSpec =>
  agent === 'fake' ? fakeSpec(fakeScript()) : SPECS[agent];

function traitsOf(agent: AgentName, settings: AgentLaunchSettings): AgentTraits {
  const spec = specOf(agent, () => '');
  const refusal = refusalFor(agent, settings);
  return {
    efforts: spec.efforts,
    contextWindows: spec.contextWindows,
    skillFolder: spec.skillDir,
    files: spec.workspaceFiles ?? {},
    toolCallsObserved: spec.toolCallsObserved,
    ...(refusal === undefined ? {} : { refusal }),
  };
}

export function traceVariables(spec: CliSpec, trace: AgentTrace | undefined): Record<string, string> {
  if (trace === undefined) return {};
  return {
    TRACEPARENT: trace.traceparent,
    ...spec.traceEnvironment?.(receiverEndpoint(trace.receiverPort), trace.content === true),
    ...exportEnvironment(trace.runId, trace.receiverPort),
  };
}

function installedScripts(ports: AgentHarnessPorts, { spec, task }: Start, root: AbsolutePath): string[] {
  if (task.skill === undefined) return [];
  const folder = path.join(root, spec.skillDir, task.skill, 'scripts') as AbsolutePath;
  return (ports.fs.list(folder) ?? [])
    .map((entry) => entry.name)
    .filter((name) => name.endsWith('.sh'))
    .sort();
}

function writeWorkspaceFiles(ports: AgentHarnessPorts, spec: CliSpec, root: AbsolutePath): void {
  for (const [relative, text] of Object.entries(spec.workspaceFiles ?? {})) {
    const file = path.join(root, relative) as AbsolutePath;
    ports.fs.makeDirectory(path.dirname(file) as AbsolutePath, false);
    ports.fs.write(file, text);
  }
}

interface Start {
  readonly spec: CliSpec;
  readonly command: string;
  readonly task: AgentTask;
}

const argsContext = (ports: AgentHarnessPorts, start: Start, root: AbsolutePath): ArgsContext => ({
  skill: start.task.skill,
  message: start.task.message,
  sessionId: ports.machine.randomId(),
  root,
  model: start.task.model,
  effort: start.task.effort,
  contextWindow: start.task.contextWindow,
  scripts: installedScripts(ports, start, root),
});

const launchOf = ({ spec, task }: Start): Pick<Launch, 'environment' | 'timeoutMilliseconds'> => ({
  environment: { ...task.environment, ...traceVariables(spec, task.trace) },
  timeoutMilliseconds: task.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
});

const answerOf = (spec: CliSpec, { stdout, ...ended }: CliResult): AgentAnswer => ({ ...spec.parse(stdout), ...ended });

async function runInFolder(ports: AgentHarnessPorts, start: Start, root: AbsolutePath): Promise<AgentAnswer> {
  const { spec, command } = start;
  writeWorkspaceFiles(ports, spec, root);
  const args = spec.args(argsContext(ports, start, root));
  return answerOf(spec, await launchCli(ports, { ...launchOf(start), command, args, cwd: root }));
}

interface IsolatedStart extends Start {
  readonly isolated: IsolatedLaunch;
}

async function handOverAccount(
  ports: AgentHarnessPorts,
  { command, task, isolated: { account } }: IsolatedStart,
  { repository, copy }: { readonly repository: AbsolutePath; readonly copy: IsolatedPlace },
): Promise<void> {
  if (account === undefined) return;
  const { stdout } = await launchCli(ports, {
    command,
    args: account.args,
    input: account.input,
    cwd: repository,
    isolation: { additions: {}, omits: copy.environment.omits },
    timeoutMilliseconds: ACCOUNT_TIMEOUT_MILLISECONDS,
  });
  const text = account.fileText(stdout);
  if (text === undefined) {
    throw new Error(`cannot run ${task.agent} isolated: it names no account that is signed in through the keychain`);
  }
  const file = path.join(copy.temporary, account.file) as AbsolutePath;
  ports.fs.makeDirectory(path.dirname(file) as AbsolutePath, false);
  ports.fs.write(file, text);
}

function environmentIn(copy: IsolatedPlace, { folders }: IsolatedLaunch): IsolatedEnvironment {
  const moved = Object.entries(folders).map(([variable, folder]) => [variable, path.join(copy.temporary, folder)]);
  return { ...copy.environment, additions: { ...copy.environment.additions, ...Object.fromEntries(moved) } };
}

async function runInCopy(ports: AgentHarnessPorts, start: IsolatedStart, copy: IsolatedPlace): Promise<AgentAnswer> {
  const { spec, command, isolated } = start;
  const launch = launchOf(start);
  const result = await launchCli(ports, {
    ...launch,
    ...copy.wrap(command, isolated.args(argsContext(ports, start, copy.root))),
    cwd: copy.root,
    environment: { ...launch.environment, ...isolated.environment },
    isolation: environmentIn(copy, isolated),
  });
  return { ...answerOf(spec, result), refusedConnections: copy.refusedConnections() };
}

async function runIsolated(
  ports: AgentHarnessPorts,
  start: IsolatedStart,
  { repository, commit }: IsolatedRepositoryPlace,
): Promise<AgentAnswer> {
  const { trace } = start.task;
  const copy = await openIsolation(ports, {
    repository,
    commit,
    access: start.isolated.access,
    loopbackPorts: trace === undefined ? [] : [trace.receiverPort],
  });
  try {
    await handOverAccount(ports, start, { repository, copy });
    return await runInCopy(ports, start, copy);
  } finally {
    await copy.close();
  }
}

function isolatedLaunchOf(agent: AgentName, spec: CliSpec): IsolatedLaunch {
  if (spec.isolated !== undefined) return spec.isolated;
  throw new Error(
    `cannot run ${agent} isolated: its own command sandbox cannot start inside ours (${ISOLATION_DECISION})`,
  );
}

function startOf(spec: CliSpec, settings: AgentLaunchSettings, task: AgentTask): Start {
  return { spec, command: binaryFor(task.agent, settings) ?? spec.binaryName, task };
}

async function run(ports: AgentHarnessPorts, settings: AgentLaunchSettings, task: AgentTask): Promise<AgentAnswer> {
  const spec = specOf(task.agent, () => ports.assets.text(FAKE_CLI_ASSET));
  const { place } = task;
  if (place.kind === 'folder') return runInFolder(ports, startOf(spec, settings, task), place.root);
  const isolated = isolatedLaunchOf(task.agent, spec);
  return runIsolated(ports, { ...startOf(spec, settings, task), isolated }, place);
}

async function ask(
  ports: AgentHarnessPorts,
  settings: AgentLaunchSettings,
  question: AgentQuestion,
): Promise<AgentReply> {
  const runJudge = question.agent === 'copilot' ? runCopilotJudge : runClaudeJudge;
  const { stdout, exitCode, stderr, timedOut } = await runJudge(ports, question.message, {
    binary: binaryFor(question.agent, settings),
    model: question.model,
    leaseEnvironment: question.environment,
    timeoutMilliseconds: question.timeoutMilliseconds,
  });
  return { output: stdout, exitCode, stderr, timedOut };
}

export function hostAgentHarness(ports: AgentHarnessPorts, settings: AgentLaunchSettings = {}): AgentHarness {
  return {
    traits: (agent) => traitsOf(agent, settings),
    run: (task) => run(ports, settings, task),
    ask: (question) => ask(ports, settings, question),
  };
}
