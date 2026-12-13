import { readFileSync } from 'node:fs';
import path from 'node:path';
import { claudeAgent } from '../adapters/claude.ts';
import { copilotAgent } from '../adapters/copilot.ts';
import { fakeAgent } from '../adapters/fake.ts';
import type { AgentOptions } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import { fixtureFolder, runFailure, runMetadata } from '../metadata.pure.ts';
import type { Agent } from '../ports.ts';
import { replayOf, type CaseKey, type Replay } from '../regrade/replay.pure.ts';
import { binaryFor, parseProviderConfig, type AgentName, type ProviderConfig } from './agent-choice.pure.ts';

const FACTORIES: Record<AgentName, (options: AgentOptions) => Agent> = {
  claude: claudeAgent,
  copilot: copilotAgent,
  fake: fakeAgent,
};

interface ProviderOptions {
  readonly id?: string;
  readonly config?: unknown;
}

interface CallContext {
  readonly vars?: Record<string, unknown>;
  readonly traceparent?: string;
  readonly test?: { readonly metadata?: Record<string, unknown> };
}

const caseIdOf = (context: CallContext): string | undefined => {
  const id = context.test?.metadata?.id;
  return typeof id === 'string' ? id : undefined;
};

const requiredEnvironment = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === '')
    throw new Error(`${name} is not set; start a run with \`npm run evals -- <skill>\``);
  return value;
};

/** promptfoo loads this file as the case's provider: one message to an agent in a fresh workspace. */
export default class AgentProvider {
  private readonly config: ProviderConfig;
  private readonly agent: Agent;
  /** Set under `--regrade`: the last run's stored rows, answered instead of calling the CLI. */
  private readonly replay?: Replay;
  private readonly regradedFrom?: string;
  /** promptfoo sets this to the provider's `label` from promptfooconfig.yaml after it builds the provider; every stored row carries it. */
  label?: string;

  constructor(options: ProviderOptions = {}) {
    this.config = parseProviderConfig(options.config);
    this.agent = FACTORIES[this.config.agent]({
      repoRoot: requiredEnvironment('EVALS_REPO_ROOT'),
      binary: binaryFor(this.config.agent, process.env),
      model: this.config.model,
      effort: this.config.effort,
    });
    const stored = process.env.EVALS_REGRADE_FROM;
    if (stored !== undefined && stored !== '') {
      this.replay = replayOf(JSON.parse(readFileSync(stored, 'utf8')));
      this.regradedFrom = path.basename(path.dirname(stored));
    }
  }

  id(): string {
    return `agent:${this.config.agent}`;
  }

  async callApi(prompt: string, context: CallContext = {}) {
    const vars = isRecord(context.vars) ? context.vars : {};
    if (this.replay !== undefined) return this.replayed(this.replay, { prompt, vars, id: caseIdOf(context) });
    const fixture =
      typeof vars.fixture === 'string'
        ? fixtureFolder(requiredEnvironment('EVALS_SKILL_DIR'), vars.fixture)
        : undefined;
    const result = await this.agent.run({
      message: prompt,
      skill: this.config.skill ?? path.basename(requiredEnvironment('EVALS_SKILL_DIR')),
      fixture,
      ref: requiredEnvironment('EVALS_REF'),
      traceparent: context.traceparent,
    });
    const failure = runFailure(result);
    const row = { output: result.output, metadata: runMetadata(result) };
    return failure === undefined ? row : { ...row, error: failure };
  }

  /** `--regrade`: the stored output and metadata go back to promptfoo, which scores them with the graders as they are now. */
  private replayed(replay: Replay, call: Omit<CaseKey, 'provider'>) {
    const stored = replay.next({ ...call, provider: this.label ?? this.id() });
    if (stored === undefined) {
      return { error: 'no stored output for this case in the last run; run without --regrade first' };
    }
    const row = { output: stored.output, metadata: { ...stored.metadata, regradedFrom: this.regradedFrom } };
    return stored.error === undefined ? row : { ...row, error: stored.error };
  }
}
