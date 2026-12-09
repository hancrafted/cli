import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { withoutGitVariables } from '../git-environment.ts';
import type { Agent, AgentRequest, AgentResult } from '../ports.ts';
import { runProcess } from '../process.ts';
import { createWorkspace } from '../workspace.ts';
import type { ParsedRun } from './claude-stream.pure.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 20 * 60_000;

export interface ArgsContext {
  readonly skill: string;
  readonly message: string;
  readonly sessionId: string;
  readonly root: string;
  readonly model: string | undefined;
  /** File names of the shell scripts in the installed skill's `scripts/` folder, sorted. */
  readonly scripts: readonly string[];
}

export interface CliSpec {
  readonly binaryName: string;
  readonly skillDir: string;
  readonly toolCallsObserved: boolean;
  args(context: ArgsContext): string[];
  parse(stdout: string): ParsedRun;
}

export interface AgentOptions {
  readonly repoRoot: string;
  readonly binary?: string;
  readonly model?: string;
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

function environment(traceparent: string | undefined): NodeJS.ProcessEnv {
  return {
    ...withoutGitVariables(process.env),
    CLAUDECODE: undefined,
    ...(traceparent === undefined ? {} : { TRACEPARENT: traceparent }),
  };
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
    scripts: installedScripts(root, spec.skillDir, request.skill),
  };
  const result = await runProcess({
    command: options.binary ?? spec.binaryName,
    args: spec.args(context),
    cwd: root,
    env: environment(request.traceparent),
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
        const { result, parsed } = await execute({ spec, options, request, root: workspace.root });
        return {
          output: parsed.output,
          toolCalls: parsed.toolCalls,
          toolCallsObserved: spec.toolCallsObserved,
          files: await workspace.snapshot(),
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
