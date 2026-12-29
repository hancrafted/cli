import path from 'node:path';
import type {
  AbsolutePath,
  AgentAnswer,
  AgentLaunchSettings,
  AgentName,
  AgentPlace,
  AgentQuestion,
  AgentReply,
  Agents,
  AgentTask,
  AgentTrace,
  AgentTraits,
  AssetId,
} from '@hancrafted/kernel';
import { openIsolation } from '../isolation/isolation.impure.ts';
import type { IsolatedPlace } from '../isolation/isolation.types.ts';
import type { AgentsPorts, ArgsContext, CliResult, CliSpec, Launch } from './agent-cli.types.ts';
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
const FAKE_CLI_ASSET = 'packages/host/assets/fake-cli.sh' as AssetId;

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

function installedScripts(ports: AgentsPorts, { spec, task }: Start, root: AbsolutePath): string[] {
  if (task.skill === undefined) return [];
  const folder = path.join(root, spec.skillDir, task.skill, 'scripts') as AbsolutePath;
  return (ports.fs.list(folder) ?? [])
    .map((entry) => entry.name)
    .filter((name) => name.endsWith('.sh'))
    .sort();
}

function writeWorkspaceFiles(ports: AgentsPorts, spec: CliSpec, root: AbsolutePath): void {
  for (const [relative, text] of Object.entries(spec.workspaceFiles ?? {})) {
    const file = path.join(root, relative) as AbsolutePath;
    ports.fs.makeDirectory(path.dirname(file) as AbsolutePath, false);
    ports.fs.write(file, text);
  }
}

function throughSymlink(ports: AgentsPorts, root: AbsolutePath, relative: string): boolean {
  const names = relative.split('/');
  return names.some((_name, index) => {
    const step = path.join(root, ...names.slice(0, index + 1)) as AbsolutePath;
    return ports.fs.kindOf(step, false) === 'symlink';
  });
}

function writeIntoCopy(ports: AgentsPorts, spec: CliSpec, root: AbsolutePath): void {
  const linked = Object.keys(spec.workspaceFiles ?? {}).find((relative) => throughSymlink(ports, root, relative));
  if (linked !== undefined) throw new Error(`cannot isolate: the commit holds a symlink on the way to ${linked}`);
  writeWorkspaceFiles(ports, spec, root);
}

interface Start {
  readonly spec: CliSpec;
  readonly command: string;
  readonly task: AgentTask;
}

const argsContext = (ports: AgentsPorts, start: Start, root: AbsolutePath): ArgsContext => ({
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

async function runInFolder(ports: AgentsPorts, start: Start, root: AbsolutePath): Promise<AgentAnswer> {
  const { spec, command } = start;
  writeWorkspaceFiles(ports, spec, root);
  const args = spec.args(argsContext(ports, start, root));
  return answerOf(spec, await launchCli(ports, { ...launchOf(start), command, args, cwd: root }));
}

async function runInCopy(ports: AgentsPorts, start: Start, copy: IsolatedPlace): Promise<AgentAnswer> {
  const { spec, command } = start;
  writeIntoCopy(ports, spec, copy.root);
  const launch = launchOf(start);
  const result = await launchCli(ports, {
    ...launch,
    ...copy.wrap(command, spec.isolated.args(argsContext(ports, start, copy.root))),
    cwd: copy.root,
    environment: { ...launch.environment, ...spec.isolated.environment },
    isolation: copy.environment,
  });
  return { ...answerOf(spec, result), refusedConnections: copy.refusedConnections() };
}

async function runIsolated(
  ports: AgentsPorts,
  start: Start,
  { repository, commit }: Extract<AgentPlace, { kind: 'isolated' }>,
): Promise<AgentAnswer> {
  const { trace } = start.task;
  const copy = await openIsolation(ports, {
    repository,
    commit,
    access: start.spec.isolated.access,
    loopbackPorts: trace === undefined ? [] : [trace.receiverPort],
  });
  try {
    return await runInCopy(ports, start, copy);
  } finally {
    await copy.close();
  }
}

function run(ports: AgentsPorts, settings: AgentLaunchSettings, task: AgentTask): Promise<AgentAnswer> {
  const binary = binaryFor(task.agent, settings);
  const spec = specOf(task.agent, () => ports.assets.text(FAKE_CLI_ASSET));
  const start = { spec, command: binary ?? spec.binaryName, task };
  const { place } = task;
  return place.kind === 'folder' ? runInFolder(ports, start, place.root) : runIsolated(ports, start, place);
}

async function ask(ports: AgentsPorts, settings: AgentLaunchSettings, question: AgentQuestion): Promise<AgentReply> {
  const runJudge = question.agent === 'copilot' ? runCopilotJudge : runClaudeJudge;
  const { stdout, exitCode, stderr, timedOut } = await runJudge(ports, question.message, {
    binary: binaryFor(question.agent, settings),
    model: question.model,
    leaseEnvironment: question.environment,
    timeoutMilliseconds: question.timeoutMilliseconds,
  });
  return { output: stdout, exitCode, stderr, timedOut };
}

export function hostAgents(ports: AgentsPorts, settings: AgentLaunchSettings = {}): Agents {
  return {
    traits: (agent) => traitsOf(agent, settings),
    run: (task) => run(ports, settings, task),
    ask: (question) => ask(ports, settings, question),
  };
}
