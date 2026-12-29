import path from 'node:path';
import type {
  AbsolutePath,
  AgentAnswer,
  AgentLaunchSettings,
  AgentName,
  AgentQuestion,
  AgentReply,
  Agents,
  AgentTask,
  AgentTrace,
  AgentTraits,
  AssetId,
} from '@hancrafted/kernel';
import type { AgentsPorts, CliSpec } from './agent-cli.types.ts';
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

function installedScripts(ports: AgentsPorts, spec: CliSpec, task: AgentTask): string[] {
  if (task.skill === undefined) return [];
  const folder = path.join(task.place.root, spec.skillDir, task.skill, 'scripts') as AbsolutePath;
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

function argumentsOf(ports: AgentsPorts, spec: CliSpec, task: AgentTask): string[] {
  return spec.args({
    skill: task.skill,
    message: task.message,
    sessionId: ports.machine.randomId(),
    root: task.place.root,
    model: task.model,
    effort: task.effort,
    contextWindow: task.contextWindow,
    scripts: installedScripts(ports, spec, task),
  });
}

async function run(ports: AgentsPorts, settings: AgentLaunchSettings, task: AgentTask): Promise<AgentAnswer> {
  const binary = binaryFor(task.agent, settings);
  const spec = specOf(task.agent, () => ports.assets.text(FAKE_CLI_ASSET));
  writeWorkspaceFiles(ports, spec, task.place.root);
  const { stdout, exitCode, stderr, timedOut } = await launchCli(ports, {
    command: binary ?? spec.binaryName,
    args: argumentsOf(ports, spec, task),
    cwd: task.place.root,
    environment: { ...task.environment, ...traceVariables(spec, task.trace) },
    timeoutMilliseconds: task.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  return { ...spec.parse(stdout), exitCode, stderr, timedOut };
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
