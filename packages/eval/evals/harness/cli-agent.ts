import type { AbsolutePath, Lease, Ports } from '@hancrafted/kernel';
import { under } from './absolute.pure.ts';
import { launchCli } from './launcher.ts';
import { changedFiles, changedRefs, removedFiles } from './run-metadata.pure.ts';
import type { ToolCall } from './tool-call.types.ts';
import type { Agent, AgentRequest, AgentResult } from './ports.ts';
import type { AgentSettings } from './settings.types.ts';
import { exportEnvironment, receiverEndpoint } from './traces/export-environment.pure.ts';
import { createWorkspace, type Workspace } from './workspace.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;

export const READ_ONLY_GIT = ['status', 'diff', 'log', 'show', 'rev-parse', 'check-ignore', 'ls-files', 'mv'];
export const DENIED_GIT = ['git push', 'git config', 'git remote'];

export interface ParsedRun {
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
}

export interface ArgsContext {
  readonly skill: string;
  readonly message: string;
  readonly sessionId: string;
  readonly root: string;
  readonly model: string | undefined;
  readonly effort: string | undefined;
  readonly contextWindow: number | undefined;
  readonly scripts: readonly string[];
}

export interface CliSpec {
  readonly binaryName: string;
  readonly efforts: readonly string[];
  readonly contextWindows: readonly number[];
  binary(settings: AgentSettings): string | undefined;
  readonly skillDir: string;
  readonly workspaceFiles?: Readonly<Record<string, string>>;
  readonly toolCallsObserved: boolean;
  traceEnvironment?(receiver: string, traceContent: boolean): Readonly<Record<string, string>>;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
}

export type AgentPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>;

export interface AgentOptions {
  readonly repo: AbsolutePath;
  readonly binary?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly contextWindow?: number;
  readonly timeoutMilliseconds?: number;
  readonly parent?: AbsolutePath;
  readonly runId?: string;
  readonly receiverPort: number;
  readonly traceContent?: boolean;
  readonly leaseEnvironment?: Lease['environment'];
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

async function execute(ports: AgentPorts, { spec, options, request, root }: Execution) {
  const scripts = under(root, spec.skillDir, request.skill, 'scripts');
  const context = {
    skill: request.skill,
    message: request.message,
    sessionId: ports.machine.randomId(),
    root,
    model: options.model,
    effort: options.effort,
    contextWindow: options.contextWindow,
    scripts: installedScripts(ports.fs, scripts),
  };
  const result = await launchCli(ports, {
    command: options.binary ?? spec.binaryName,
    args: spec.args(context),
    cwd: root,
    environment: { ...options.leaseEnvironment, ...traceVariables(spec, request.traceparent, options) },
    timeoutMilliseconds: options.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  return { result, parsed: spec.parse(result.stdout) };
}

function writeWorkspaceFiles(fs: Ports['fs'], root: AbsolutePath, files: CliSpec['workspaceFiles'] = {}): void {
  for (const [relative, text] of Object.entries(files)) fs.write(under(root, relative), text);
}

async function takeState(workspace: Workspace) {
  return { files: workspace.snapshot(), refs: await workspace.refs() };
}

type State = Awaited<ReturnType<typeof takeState>>;

function resultOf(
  spec: CliSpec,
  { result, parsed }: Awaited<ReturnType<typeof execute>>,
  { before, after }: { before: State; after: State },
): AgentResult {
  return {
    output: parsed.output,
    toolCalls: parsed.toolCalls,
    toolCallsObserved: spec.toolCallsObserved,
    files: changedFiles(before.files, after.files),
    removedFiles: removedFiles(before.files, after.files),
    changedRefs: changedRefs(before.refs, after.refs),
    exitCode: result.exitCode,
    stderr: result.stderr,
    timedOut: result.timedOut,
  };
}

export function createCliAgent(spec: CliSpec, ports: AgentPorts, options: AgentOptions): Agent {
  return {
    async run(request): Promise<AgentResult> {
      const workspace = await createWorkspace(ports, {
        repo: options.repo,
        skill: request.skill,
        ref: request.ref,
        skillDir: spec.skillDir,
        fixture: request.fixture,
        checkout: request.checkout,
        parent: options.parent,
      });
      try {
        writeWorkspaceFiles(ports.fs, workspace.root, spec.workspaceFiles);
        const before = await takeState(workspace);
        const run = await execute(ports, { spec, options, request, root: workspace.root });
        return resultOf(spec, run, { before, after: await takeState(workspace) });
      } finally {
        workspace.remove();
      }
    },
  };
}
