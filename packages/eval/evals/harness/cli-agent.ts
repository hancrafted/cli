import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { launchCli } from './launcher.ts';
import { changedFiles } from './metadata.pure.ts';
import type { Agent, AgentRequest, AgentResult, ToolCall } from './ports.ts';
import { exportEnvironment } from './traces/export-environment.pure.ts';
import { createWorkspace } from './workspace.ts';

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
  readonly scripts: readonly string[];
}

export interface CliSpec {
  readonly binaryName: string;
  readonly efforts: readonly string[];
  binary(environment: NodeJS.ProcessEnv): string | undefined;
  readonly skillDir: string;
  readonly toolCallsObserved: boolean;
  readonly traceEnvironment?: Readonly<Record<string, string>>;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
}

export interface AgentOptions {
  readonly repoRoot: string;
  readonly binary?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly timeoutMilliseconds?: number;
  readonly parent?: string;
  readonly environment?: NodeJS.ProcessEnv;
}

export function binaryFromEnvironment(
  cli: string,
  variable: string,
  environment: NodeJS.ProcessEnv,
): string | undefined {
  const binary = environment[variable];
  if (binary === undefined && environment.EVALS_LIVE !== '1') {
    throw new Error(`a run against the real ${cli} CLI spends subscription runs; set EVALS_LIVE=1 to opt in`);
  }
  return binary;
}

function installedScripts(root: string, skillDir: string, skill: string): string[] {
  try {
    return readdirSync(path.join(root, skillDir, skill, 'scripts'))
      .filter((name) => name.endsWith('.sh'))
      .sort();
  } catch {
    return [];
  }
}

function traceVariables(
  spec: CliSpec,
  traceparent: string | undefined,
  parentEnvironment: NodeJS.ProcessEnv,
): Record<string, string> {
  if (traceparent === undefined) return {};
  return { TRACEPARENT: traceparent, ...spec.traceEnvironment, ...exportEnvironment(parentEnvironment.EVALS_RUN_ID) };
}

interface Execution {
  readonly spec: CliSpec;
  readonly options: AgentOptions;
  readonly request: AgentRequest;
  readonly root: string;
}

async function execute({ spec, options, request, root }: Execution) {
  const context = {
    skill: request.skill,
    message: request.message,
    sessionId: randomUUID(),
    root,
    model: options.model,
    effort: options.effort,
    scripts: installedScripts(root, spec.skillDir, request.skill),
  };
  const parentEnvironment = options.environment ?? process.env;
  const result = await launchCli({
    command: options.binary ?? spec.binaryName,
    args: spec.args(context),
    cwd: root,
    parentEnvironment,
    environment: traceVariables(spec, request.traceparent, parentEnvironment),
    timeoutMilliseconds: options.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  return { result, parsed: spec.parse(result.stdout) };
}

export function createCliAgent(spec: CliSpec, options: AgentOptions): Agent {
  return {
    async run(request): Promise<AgentResult> {
      const workspace = await createWorkspace({
        repoRoot: options.repoRoot,
        skill: request.skill,
        ref: request.ref,
        skillDir: spec.skillDir,
        fixture: request.fixture,
        parent: options.parent,
      });
      try {
        const before = await workspace.snapshot();
        const { result, parsed } = await execute({ spec, options, request, root: workspace.root });
        return {
          output: parsed.output,
          toolCalls: parsed.toolCalls,
          toolCallsObserved: spec.toolCallsObserved,
          files: changedFiles(before, await workspace.snapshot()),
          exitCode: result.exitCode,
          stderr: result.stderr,
          timedOut: result.timedOut,
        };
      } finally {
        await workspace.remove();
      }
    },
  };
}
