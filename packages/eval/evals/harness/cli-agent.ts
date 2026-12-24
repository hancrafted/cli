import type { AbsolutePath, Lease, Ports } from '@hancrafted/kernel';
import { under } from './absolute.pure.ts';
import { launchCli } from './launcher.ts';
import { changedRefs, workspaceChanges } from './run-metadata.pure.ts';
import type { SkillCall, ToolCall } from './tool-call.types.ts';
import type { Agent, AgentRequest, AgentResult } from './ports.ts';
import type { AgentSettings } from './settings.types.ts';
import type { SkillInstall } from './skill-install.types.ts';
import { exportEnvironment, receiverEndpoint } from './traces/export-environment.pure.ts';
import { createWorkspace, type Workspace } from './workspace.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;

export const READ_ONLY_GIT = ['status', 'diff', 'log', 'show', 'rev-parse', 'check-ignore', 'ls-files', 'mv'];
export const DENIED_GIT = ['git push', 'git config', 'git remote'];

export interface ParsedRun {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
  readonly skillCalls?: readonly SkillCall[];
}

export interface ArgsContext {
  readonly skill: string;
  readonly message: string;
  readonly sessionId: string;
  readonly root: string;
  readonly model: string | undefined;
  readonly effort: string | undefined;
  readonly scripts: readonly string[];
  readonly writable?: readonly string[];
}

export interface CliMode {
  readonly skillDir: string;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
}

export interface CollectionMode extends CliMode {
  readonly agentId: string;
  readonly settingsFolderVariable?: string;
  readonly personalVariables?: readonly string[];
}

export interface CliSpec extends CliMode {
  readonly collection: CollectionMode;
  readonly binaryName: string;
  readonly efforts: readonly string[];
  binary(settings: AgentSettings): string | undefined;
  readonly toolCallsObserved: boolean;
  traceEnvironment?(receiver: string, traceContent: boolean): Readonly<Record<string, string>>;
}

export type AgentPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>;

export interface AgentOptions {
  readonly repo: AbsolutePath;
  readonly binary?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly timeoutMilliseconds?: number;
  readonly parent?: AbsolutePath;
  readonly runId?: string;
  readonly receiverPort: number;
  readonly traceContent?: boolean;
  readonly leaseEnvironment?: Lease['environment'];
  readonly writable?: readonly string[];
}

export function binaryFromSettings(
  cli: string,
  binary: string | undefined,
  settings: AgentSettings,
): string | undefined {
  if (binary === undefined && !settings.live) {
    throw new Error(`a run against the real ${cli} CLI spends subscription runs; set EVALS_LIVE=1 to opt in`);
  }
  return binary;
}

function installedScripts(fs: Ports['fs'], scripts: AbsolutePath): string[] {
  return (fs.list(scripts) ?? [])
    .map((entry) => entry.name)
    .filter((name) => name.endsWith('.sh'))
    .sort();
}

export function traceVariables(
  spec: CliSpec,
  traceparent: string | undefined,
  options: Pick<AgentOptions, 'runId' | 'receiverPort' | 'traceContent'>,
): Record<string, string> {
  if (traceparent === undefined) return {};
  return {
    TRACEPARENT: traceparent,
    ...spec.traceEnvironment?.(receiverEndpoint(options.receiverPort), options.traceContent === true),
    ...exportEnvironment(options.runId, options.receiverPort),
  };
}

interface Execution {
  readonly spec: CliSpec;
  readonly options: AgentOptions;
  readonly request: AgentRequest;
  readonly root: AbsolutePath;
}

const modeOf = (spec: CliSpec, install: SkillInstall): CliMode =>
  install.kind === 'collection' ? spec.collection : spec;

const skillNameOf = (install: SkillInstall): string => (install.kind === 'single' ? install.skill : '');

function emptySettingsFolder(ports: AgentPorts, spec: CliSpec, { request, root }: Execution): Record<string, string> {
  const variable = spec.collection.settingsFolderVariable;
  if (request.install.kind === 'single' || variable === undefined) return {};
  const folder = under(root, '.eval', 'agent-home');
  ports.fs.makeDirectory(folder, false);
  return { [variable]: folder };
}

const withheldVariables = (spec: CliSpec, install: SkillInstall): readonly string[] =>
  install.kind === 'collection' ? (spec.collection.personalVariables ?? []) : [];

async function execute(ports: AgentPorts, execution: Execution) {
  const { spec, options, request, root } = execution;
  const mode = modeOf(spec, request.install);
  const skill = skillNameOf(request.install);
  const scripts = skill === '' ? [] : installedScripts(ports.fs, under(root, mode.skillDir, skill, 'scripts'));
  const context = {
    skill,
    message: request.message,
    sessionId: ports.machine.randomId(),
    root,
    model: options.model,
    effort: options.effort,
    scripts,
    writable: options.writable,
  };
  const result = await launchCli(ports, {
    command: options.binary ?? spec.binaryName,
    args: mode.args(context),
    cwd: root,
    environment: {
      ...options.leaseEnvironment,
      ...traceVariables(spec, request.traceparent, options),
      ...emptySettingsFolder(ports, spec, execution),
    },
    withheldVariables: withheldVariables(spec, request.install),
    timeoutMilliseconds: options.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  return { result, parsed: mode.parse(result.stdout) };
}

const skillCallsOf = (install: SkillInstall, parsed: ParsedRun): { skillCalls?: readonly SkillCall[] } =>
  install.kind === 'collection' ? { skillCalls: parsed.skillCalls ?? [] } : {};

type Answer = Awaited<ReturnType<typeof execute>>;

const answerOf = (spec: CliSpec, install: SkillInstall, { result, parsed }: Answer) => ({
  output: parsed.output,
  toolCalls: parsed.toolCalls,
  toolCallsObserved: spec.toolCallsObserved,
  exitCode: result.exitCode,
  stderr: result.stderr,
  timedOut: result.timedOut,
  ...skillCallsOf(install, parsed),
});

async function takeState(workspace: Workspace) {
  return { files: workspace.snapshot(), refs: await workspace.refs() };
}

type State = Awaited<ReturnType<typeof takeState>>;

const changesOf = (before: State, after: State) => ({
  ...workspaceChanges(before.files, after.files),
  changedRefs: changedRefs(before.refs, after.refs),
});

export function createCliAgent(spec: CliSpec, ports: AgentPorts, options: AgentOptions): Agent {
  return {
    async run(request): Promise<AgentResult> {
      const workspace = await createWorkspace(ports, {
        repo: options.repo,
        install: request.install,
        ref: request.ref,
        skillDir: modeOf(spec, request.install).skillDir,
        agentId: spec.collection.agentId,
        fixture: request.fixture,
        parent: options.parent,
      });
      try {
        const before = await takeState(workspace);
        const answer = await execute(ports, { spec, options, request, root: workspace.root });
        const changes = changesOf(before, await takeState(workspace));
        return { ...answerOf(spec, request.install, answer), ...changes };
      } finally {
        workspace.remove();
      }
    },
  };
}
