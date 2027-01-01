import type { AbsolutePath, AgentName, AgentHarness, AgentTraits, Lease, Ports } from '@hancrafted/kernel';

import { under } from './absolute.pure.ts';
import type { Agent, AgentRequest, AgentResult } from './ports.ts';
import { changedFiles, changedRefs, removedFiles } from './run-metadata.pure.ts';
import { createWorkspace, type Workspace } from './workspace.ts';

export type WorkspaceAgentPorts = Pick<Ports, 'fs' | 'proc' | 'machine'> & { readonly agentHarness: AgentHarness };

export interface WorkspaceAgentOptions {
  readonly agent: AgentName;
  readonly repo: AbsolutePath;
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

function taskOf(options: WorkspaceAgentOptions, request: AgentRequest, root: AbsolutePath) {
  const { agent, model, effort, contextWindow, timeoutMilliseconds, runId, receiverPort } = options;
  const { traceparent } = request;
  const trace =
    traceparent === undefined
      ? undefined
      : { traceparent, receiverPort, runId, content: options.traceContent === true };
  return {
    agent,
    message: request.message,
    skill: request.skill,
    place: { kind: 'folder' as const, root },
    model,
    effort,
    contextWindow,
    trace,
    environment: options.leaseEnvironment,
    timeoutMilliseconds,
  };
}

function writeAgentFiles(fs: Ports['fs'], root: AbsolutePath, files: Readonly<Record<string, string>>): void {
  for (const [relative, text] of Object.entries(files)) fs.write(under(root, relative), text);
}

async function takeState(workspace: Workspace) {
  return { files: workspace.snapshot(), refs: await workspace.refs() };
}

interface PreparedRun {
  readonly traits: AgentTraits;
  readonly workspace: Workspace;
  readonly request: AgentRequest;
}

async function observedRun(
  ports: WorkspaceAgentPorts,
  options: WorkspaceAgentOptions,
  { traits, workspace, request }: PreparedRun,
): Promise<AgentResult> {
  writeAgentFiles(ports.fs, workspace.root, traits.files);
  const before = await takeState(workspace);
  const answer = await ports.agentHarness.run(taskOf(options, request, workspace.root));
  const after = await takeState(workspace);
  return {
    ...answer,
    toolCallsObserved: traits.toolCallsObserved,
    files: changedFiles(before.files, after.files),
    removedFiles: removedFiles(before.files, after.files),
    changedRefs: changedRefs(before.refs, after.refs),
  };
}

export function workspaceAgent(ports: WorkspaceAgentPorts, options: WorkspaceAgentOptions): Agent {
  const traits = ports.agentHarness.traits(options.agent);
  if (traits.refusal !== undefined) throw new Error(traits.refusal);
  return {
    async run(request): Promise<AgentResult> {
      const workspace = await createWorkspace(ports, {
        repo: options.repo,
        skill: request.skill,
        ref: request.ref,
        skillDir: traits.skillFolder,
        fixture: request.fixture,
        checkout: request.checkout,
        parent: options.parent,
      });
      try {
        return await observedRun(ports, options, { traits, workspace, request });
      } finally {
        workspace.remove();
      }
    },
  };
}
