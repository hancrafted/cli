import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { withoutGitVariables } from './git-environment.ts';
import { changedFiles } from './metadata.pure.ts';
import type { Agent, AgentRequest, AgentResult, ToolCall } from './ports.ts';
import { runProcess } from './process.ts';
import { exportEnvironment } from './traces/export-environment.pure.ts';
import { createWorkspace } from './workspace.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;

/** Read-only git subcommands every CLI may run; each adapter spells them in its own tool syntax. */
export const READ_ONLY_GIT = ['status', 'diff', 'log', 'show', 'rev-parse', 'check-ignore', 'ls-files', 'mv'];
/** Git commands no CLI may run: they publish or rewire the workspace's repository. */
export const DENIED_GIT = ['git push', 'git config', 'git remote'];

/** What a CLI's stdout yields: the final text and the tool calls it reported. */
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
  /** File names of the shell scripts in the installed skill's `scripts/` folder, sorted. */
  readonly scripts: readonly string[];
}

export interface CliSpec {
  readonly binaryName: string;
  readonly skillDir: string;
  readonly toolCallsObserved: boolean;
  /** Variables that switch the CLI's own OpenTelemetry export on; the endpoint and the run tag are added for every CLI. */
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
}

/** The skill's own `.sh` scripts as installed in the workspace; tests and helpers beside them are not run by the skill. */
function installedScripts(root: string, skillDir: string, skill: string): string[] {
  try {
    return readdirSync(path.join(root, skillDir, skill, 'scripts'))
      .filter((name) => name.endsWith('.sh'))
      .sort();
  } catch {
    return [];
  }
}

/** The run's trace context and OTLP export, only when promptfoo gave a `traceparent`; `EVALS_RUN_ID` comes from the run entry. */
function traceVariables(spec: CliSpec, traceparent: string | undefined): NodeJS.ProcessEnv {
  if (traceparent === undefined) return {};
  return { TRACEPARENT: traceparent, ...spec.traceEnvironment, ...exportEnvironment(process.env.EVALS_RUN_ID) };
}

function environment(spec: CliSpec, traceparent: string | undefined): NodeJS.ProcessEnv {
  return { ...withoutGitVariables(process.env), CLAUDECODE: undefined, ...traceVariables(spec, traceparent) };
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
  const result = await runProcess({
    command: options.binary ?? spec.binaryName,
    args: spec.args(context),
    cwd: root,
    env: environment(spec, request.traceparent),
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
