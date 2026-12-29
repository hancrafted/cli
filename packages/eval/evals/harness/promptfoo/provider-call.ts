import path from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { antigravityAgent } from '../adapters/antigravity.ts';
import { claudeAgent } from '../adapters/claude.ts';
import { codexAgent } from '../adapters/codex.ts';
import { copilotAgent } from '../adapters/copilot.ts';
import { fakeAgent } from '../adapters/fake.ts';
import type { AgentOptions, AgentPorts } from '../cli-agent.ts';
import { fixtureFolder } from '../fixture-folder.ts';
import { isRecord } from '../guards.pure.ts';
import { runFailure, runMetadata } from '../run-metadata.pure.ts';
import type { Agent } from '../ports.ts';
import { replayOf, type CaseKey } from '../regrade/replay.pure.ts';
import type { AgentSettings } from '../settings.types.ts';
import { binaryFor, parseProviderConfig, type AgentName } from './agent-choice.ts';
import { readRun } from './results-reader.ts';
import type { CallContext, LeasedCall, ProviderCall, ProviderResult } from './shim-protocol.pure.ts';

const FACTORIES: Record<AgentName, (ports: AgentPorts, options: AgentOptions) => Agent> = {
  claude: claudeAgent,
  copilot: copilotAgent,
  antigravity: antigravityAgent,
  codex: codexAgent,
  fake: fakeAgent,
};

const caseIdOf = (context: CallContext): string | undefined => context.test?.metadata?.id;

function replayed(ports: AgentPorts, call: ProviderCall, regradeFrom: AbsolutePath): ProviderResult {
  const { label } = call.options;
  const config = parseProviderConfig(call.options.config);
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

async function live(
  ports: AgentPorts,
  settings: AgentSettings,
  { call, leaseEnvironment }: LeasedCall<ProviderCall>,
): Promise<ProviderResult> {
  const config = parseProviderConfig(call.options.config);
  const skillFolder = call.run.skillFolder as AbsolutePath;
  const vars = isRecord(call.context.vars) ? call.context.vars : {};
  const agent = FACTORIES[config.agent](ports, {
    repo: call.run.repo as AbsolutePath,
    binary: binaryFor(config.agent, settings),
    model: config.model,
    effort: config.effort,
    contextWindow: config.contextWindow,
    runId: call.run.runId,
    receiverPort: call.run.receiverPort,
    traceContent: call.run.traceContent === true,
    leaseEnvironment,
  });
  const result = await agent.run({
    message: call.prompt,
    skill: config.skill ?? path.basename(skillFolder),
    fixture: typeof vars.fixture === 'string' ? fixtureFolder(skillFolder, vars.fixture) : undefined,
    ref: call.run.ref,
    traceparent: call.context.traceparent,
  });
  const failure = runFailure(result);
  const row = { output: result.output, metadata: runMetadata(result) };
  return failure === undefined ? row : { ...row, error: failure };
}

export function answerProviderCall(
  ports: AgentPorts,
  settings: AgentSettings,
  leased: LeasedCall<ProviderCall>,
): Promise<ProviderResult> {
  const { call } = leased;
  const { regradeFrom } = call.run;
  if (regradeFrom !== undefined && regradeFrom !== '') {
    return Promise.resolve(replayed(ports, call, regradeFrom as AbsolutePath));
  }
  return live(ports, settings, leased);
}
