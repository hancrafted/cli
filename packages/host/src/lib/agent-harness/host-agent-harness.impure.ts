import path from 'node:path';
import type {
  AbsolutePath,
  AgentAnswer,
  AgentLaunchSettings,
  AgentName,
  AgentHarness,
  AgentTask,
  AgentTrace,
  AgentTraits,
  AssetId,
  IsolatedRepositoryPlace,
} from '@hancrafted/kernel';
import { openIsolation, refuseOtherPlatform } from '../isolation/isolation.impure.ts';
import type { IsolatedEnvironment, IsolatedPlace } from '../isolation/isolation.types.ts';
import type {
  AgentHarnessPorts,
  ArgsContext,
  CliResult,
  CliSpec,
  IsolatedLaunch,
  Launch,
  SignInVariable,
} from './agent-cli.types.ts';
import { antigravitySpec } from './antigravity.pure.ts';
import { binaryFor, refusalFor } from './binary-choice.pure.ts';
import { claudeSpec } from './claude.pure.ts';
import { codexSpec } from './codex.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { exportEnvironment, receiverEndpoint } from './export-environment.pure.ts';
import { fakeSpec } from './fake.pure.ts';
import { runJudge } from './judge.impure.ts';
import { launchCli } from './launcher.impure.ts';
import { leftBehindAfter } from './left-behind.impure.ts';
import { refuseUnsafeArgument } from './message-argument.pure.ts';
import { signInVariable } from './sign-in-token.impure.ts';
import { withoutTokens } from './sign-in-token.pure.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;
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
    ...(settings.binaries?.[agent] === undefined ? {} : { standIn: true }),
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

interface RunPaths {
  readonly root: AbsolutePath;
  readonly usageReport: AbsolutePath | undefined;
}

const usageReportIn = (spec: CliSpec, folder: AbsolutePath): AbsolutePath | undefined =>
  spec.usageReportName === undefined ? undefined : (path.join(folder, spec.usageReportName) as AbsolutePath);

const isPlainFile = ({ fs }: AgentHarnessPorts, file: AbsolutePath): boolean =>
  fs.kindOf(file, false) === 'file' && fs.realPath(file) === file;

function textOfReport(ports: AgentHarnessPorts, file: AbsolutePath | undefined): string | undefined {
  if (file === undefined || !isPlainFile(ports, file)) return undefined;
  const read = ports.fs.read(file);
  return read.kind === 'text' ? read.text : undefined;
}

const argsContext = (ports: AgentHarnessPorts, start: Start, { root, usageReport }: RunPaths): ArgsContext => ({
  usageReport,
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

const answerOf = (spec: CliSpec, { stdout, ...ended }: CliResult, reportText: string | undefined): AgentAnswer => ({
  ...spec.parse(stdout, reportText),
  ...ended,
  ...(spec.modelAnswered === undefined ? {} : { modelAnswered: spec.modelAnswered(stdout) }),
});

function usageFolder(ports: AgentHarnessPorts, spec: CliSpec): AbsolutePath | undefined {
  if (spec.usageReportName === undefined) return undefined;
  const made = ports.fs.makeTemporaryDirectory('agent-usage-');
  return ports.fs.realPath(made) ?? made;
}

async function runInFolder(ports: AgentHarnessPorts, start: Start, root: AbsolutePath): Promise<AgentAnswer> {
  const { spec, command } = start;
  writeWorkspaceFiles(ports, spec, root);
  const folder = usageFolder(ports, spec);
  try {
    const usageReport = folder === undefined ? undefined : usageReportIn(spec, folder);
    const args = spec.args(argsContext(ports, start, { root, usageReport }));
    const result = await launchCli(ports, { ...launchOf(start), command, args, cwd: root });
    return answerOf(spec, result, textOfReport(ports, usageReport));
  } finally {
    if (folder !== undefined) ports.fs.remove(folder);
  }
}

interface IsolatedStart extends Start {
  readonly isolated: IsolatedLaunch;
}

function environmentIn(copy: IsolatedPlace, { folders }: IsolatedLaunch, signIn: SignInVariable): IsolatedEnvironment {
  const moved = Object.entries(folders).map(([variable, folder]) => [variable, path.join(copy.temporary, folder)]);
  return { ...copy.environment, additions: { ...copy.environment.additions, ...Object.fromEntries(moved), ...signIn } };
}

async function runInCopy(
  ports: AgentHarnessPorts,
  start: IsolatedStart,
  { copy, signIn }: { readonly copy: IsolatedPlace; readonly signIn: SignInVariable },
): Promise<AgentAnswer> {
  const { spec, command, isolated } = start;
  const launch = launchOf(start);
  const usageReport = usageReportIn(spec, copy.temporary);
  const result = await launchCli(ports, {
    ...launch,
    ...copy.wrap(command, isolated.args(argsContext(ports, start, { root: copy.root, usageReport }))),
    cwd: copy.root,
    environment: { ...launch.environment, ...isolated.environment },
    isolation: environmentIn(copy, isolated, signIn),
  });
  const answer = {
    ...answerOf(spec, result, textOfReport(ports, usageReport)),
    refusedConnections: copy.refusedConnections(),
  };
  return withoutTokens(answer, Object.values(signIn));
}

async function runIsolated(
  ports: AgentHarnessPorts,
  start: IsolatedStart,
  { repository, commit, preparedCopy }: IsolatedRepositoryPlace,
): Promise<AgentAnswer> {
  const { trace, agent } = start.task;
  refuseOtherPlatform(ports);
  const signIn = await signInVariable(ports, { agent, token: start.isolated.signIn, cwd: repository });
  const copy = await openIsolation(ports, {
    repository,
    commit,
    preparedCopy,
    access: start.isolated.access,
    loopbackPorts: trace === undefined ? [] : [trace.receiverPort],
  });
  let answer: AgentAnswer;
  try {
    answer = await runInCopy(ports, start, { copy, signIn });
    start.task.ended?.(answer);
  } catch (error) {
    await copy.close();
    throw error;
  }
  return { ...answer, ...(await leftBehindAfter(copy)) };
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
  refuseUnsafeArgument(task.message);
  const spec = specOf(task.agent, () => ports.assets.text(FAKE_CLI_ASSET));
  const { place } = task;
  if (place.kind === 'folder') return runInFolder(ports, startOf(spec, settings, task), place.root);
  const isolated = isolatedLaunchOf(task.agent, spec);
  return runIsolated(ports, { ...startOf(spec, settings, task), isolated }, place);
}

export function hostAgentHarness(ports: AgentHarnessPorts, settings: AgentLaunchSettings = {}): AgentHarness {
  return {
    traits: (agent) => traitsOf(agent, settings),
    run: (task) => run(ports, settings, task),
    async ask(question) {
      refuseUnsafeArgument(question.message);
      return runJudge(ports, question, binaryFor(question.agent, settings));
    },
  };
}
