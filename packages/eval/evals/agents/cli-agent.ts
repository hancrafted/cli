import { readdirSync } from 'node:fs';
import path from 'node:path';
import { withoutGitVariables } from '../core/git-environment.ts';
import { messageOf, type Agent, type AgentRequest, type Cli, type RunEvidence } from '../core/types.ts';
import { createWorkspace } from '../core/workspace.ts';
import type { ParsedRun } from './claude-stream.pure.ts';
import { runProcess } from './process.ts';
import type { TraceEnvironment, TraceTarget } from './trace-environment.pure.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;

export interface ArgsContext {
  readonly skill: string;
  readonly message: string;
  readonly runId: string;
  readonly root: string;
  readonly model: string | undefined;
  /** File names of the shell scripts in the installed skill's `scripts/` folder, sorted. */
  readonly scripts: readonly string[];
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

export interface CliSpec {
  readonly cli: Cli;
  readonly binaryName: string;
  readonly skillDir: string;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
  traceEnvironment(target: TraceTarget): TraceEnvironment;
}

export interface AgentOptions {
  readonly repoRoot: string;
  readonly binary?: string;
  readonly phoenixUrl?: string;
  readonly model?: string;
  readonly timeoutMilliseconds?: number;
  readonly parent?: string;
}

function runEnvironment(spec: CliSpec, phoenixUrl: string | undefined, runId: string): NodeJS.ProcessEnv {
  const tracing = phoenixUrl === undefined ? {} : spec.traceEnvironment({ phoenixUrl, runId });
  return { ...withoutGitVariables(process.env), CLAUDECODE: undefined, ...tracing };
}

interface Execution {
  readonly spec: CliSpec;
  readonly options: AgentOptions;
  readonly request: AgentRequest;
  readonly root: string;
}

async function execute({ spec, options, request, root }: Execution): Promise<RunEvidence> {
  const context = {
    skill: request.skill,
    message: messageOf(request.skill, request.testCase),
    runId: request.runId,
    root,
    model: options.model,
    scripts: installedScripts(root, spec.skillDir, request.skill),
  };
  const result = await runProcess({
    command: options.binary ?? spec.binaryName,
    args: spec.args(context),
    cwd: root,
    env: runEnvironment(spec, options.phoenixUrl, request.runId),
    timeoutMilliseconds: options.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  const parsed = spec.parse(result.stdout);
  return {
    runId: request.runId,
    cli: spec.cli,
    output: parsed.output,
    files: {},
    toolCalls: parsed.toolCalls,
    exitCode: result.exitCode,
    stderr: result.stderr,
    timedOut: result.timedOut,
    toolCallsObserved: parsed.toolCallsObserved ?? true,
  };
}

export function createCliAgent(spec: CliSpec, options: AgentOptions): Agent {
  return {
    cli: spec.cli,
    async run(request) {
      const workspace = await createWorkspace({
        repoRoot: options.repoRoot,
        skill: request.skill,
        ref: request.ref,
        skillDir: spec.skillDir,
        fixture: request.testCase.fixture,
        parent: options.parent,
      });
      try {
        const evidence = await execute({ spec, options, request, root: workspace.root });
        return { ...evidence, files: await workspace.snapshot() };
      } finally {
        await workspace.remove();
      }
    },
  };
}
