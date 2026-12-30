import path from 'node:path';
import type { AbsolutePath, AgentHarness, Ports } from '@hancrafted/kernel';
import { fixtureFolder } from '../fixture-folder.ts';
import { isRecord } from '../guards.pure.ts';
import { runFailure, runMetadata } from '../run-metadata.pure.ts';
import type { AgentRequest, Checkout } from '../ports.ts';
import { workspaceAgent, type WorkspaceAgentPorts } from '../workspace-agent.ts';
import { replayOf, type CaseKey } from '../regrade/replay.pure.ts';
import { parseProviderConfig } from './agent-choice.ts';
import { readRun } from './results-reader.ts';
import { promptfooMeasures } from './token-fields.pure.ts';
import type { CallContext, LeasedCall, ProviderCall, ProviderResult } from './shim-protocol.pure.ts';

const caseIdOf = (context: CallContext): string | undefined => context.test?.metadata?.id;

function replayed(
  ports: Pick<Ports, 'fs'> & { readonly agentHarness: AgentHarness },
  call: ProviderCall,
  regradeFrom: AbsolutePath,
): ProviderResult {
  const { label } = call.options;
  const config = parseProviderConfig(call.options.config, ports.agentHarness.traits);
  const vars = isRecord(call.context.vars) ? call.context.vars : {};
  const key: CaseKey = {
    provider: label ?? `agent:${config.agent}`,
    id: caseIdOf(call.context),
    prompt: call.prompt,
    vars,
  };
  const stored = replayOf(readRun(ports.fs, regradeFrom).rows).at(key, call.occurrence);
  if (stored === undefined) {
    return { error: 'no stored output for this case in the last run; run without --regrade first' };
  }
  const regradedFrom = path.basename(path.dirname(regradeFrom));
  const row = { output: stored.output, metadata: { ...stored.metadata, regradedFrom } };
  return stored.error === undefined ? row : { ...row, error: stored.error };
}

function checkoutOf(checkout: unknown): Checkout {
  if (checkout === undefined) return 'main';
  if (checkout === 'main' || checkout === 'linked-worktree') return checkout;
  throw new Error(`checkout ${JSON.stringify(checkout)} must be main or linked-worktree`);
}

function requestOf(call: ProviderCall, skill: string | undefined): AgentRequest {
  const skillFolder = call.run.skillFolder as AbsolutePath;
  const vars = isRecord(call.context.vars) ? call.context.vars : {};
  return {
    message: call.prompt,
    skill: skill ?? path.basename(skillFolder),
    fixture: typeof vars.fixture === 'string' ? fixtureFolder(skillFolder, vars.fixture) : undefined,
    checkout: checkoutOf(vars.checkout),
    ref: call.run.ref,
    traceparent: call.context.traceparent,
  };
}

async function live(
  ports: WorkspaceAgentPorts,
  { call, leaseEnvironment }: LeasedCall<ProviderCall>,
): Promise<ProviderResult> {
  const config = parseProviderConfig(call.options.config, ports.agentHarness.traits);
  const agent = workspaceAgent(ports, {
    agent: config.agent,
    repo: call.run.repo as AbsolutePath,
    model: config.model,
    effort: config.effort,
    contextWindow: config.contextWindow,
    runId: call.run.runId,
    receiverPort: call.run.receiverPort,
    traceContent: call.run.traceContent === true,
    leaseEnvironment,
  });
  const result = await agent.run(requestOf(call, config.skill));
  const failure = runFailure(result);
  const measures = promptfooMeasures(result.usage);
  const row = { output: result.output, metadata: runMetadata(result), ...measures };
  return failure === undefined ? row : { ...row, error: failure };
}

export function answerProviderCall(
  ports: WorkspaceAgentPorts,
  leased: LeasedCall<ProviderCall>,
): Promise<ProviderResult> {
  const { call } = leased;
  const { regradeFrom } = call.run;
  if (regradeFrom !== undefined && regradeFrom !== '') {
    return Promise.resolve(replayed(ports, call, regradeFrom as AbsolutePath));
  }
  return live(ports, leased);
}
