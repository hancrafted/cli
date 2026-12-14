import path from 'node:path';
import { claudeAgent } from '../adapters/claude.ts';
import { copilotAgent } from '../adapters/copilot.ts';
import { fakeAgent } from '../adapters/fake.ts';
import type { AgentOptions } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import { fixtureFolder } from '../fixture-folder.ts';
import { runFailure, runMetadata } from '../metadata.pure.ts';
import type { Agent } from '../ports.ts';
import { replayOf, type CaseKey, type RegradeReplay } from '../regrade/replay.pure.ts';
import { binaryFor, parseProviderConfig, type AgentName, type ProviderConfig } from './agent-choice.ts';
import { readRun } from './results-reader.ts';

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

interface ProviderSettings {
  readonly environment: NodeJS.ProcessEnv;
  readonly repoRoot: string;
  readonly runId: string | undefined;
  readonly regradeFrom: string | undefined;
  readonly skillDir: string | undefined;
  readonly ref: string | undefined;
}

const required = (value: string | undefined, name: string): string => {
  if (value === undefined || value === '')
    throw new Error(`${name} is not set; start a run with \`npm run evals -- <skill>\``);
  return value;
};

const providerSettings = (environment: NodeJS.ProcessEnv): ProviderSettings => ({
  environment,
  repoRoot: required(environment.EVALS_REPO_ROOT, 'EVALS_REPO_ROOT'),
  runId: environment.EVALS_RUN_ID,
  regradeFrom: environment.EVALS_REGRADE_FROM,
  skillDir: environment.EVALS_SKILL_DIR,
  ref: environment.EVALS_REF,
});

export default class AgentProvider {
  private readonly config: ProviderConfig;
  private readonly agent: Agent;
  private readonly replay?: RegradeReplay;
  private readonly regradedFrom?: string;
  private readonly settings: ProviderSettings;
  label?: string;

  constructor(options: ProviderOptions = {}, environment: NodeJS.ProcessEnv = process.env) {
    this.config = parseProviderConfig(options.config);
    this.settings = providerSettings(environment);
    const { repoRoot, runId, regradeFrom: stored } = this.settings;
    this.agent = FACTORIES[this.config.agent]({
      repoRoot,
      binary: binaryFor(this.config.agent, environment),
      model: this.config.model,
      effort: this.config.effort,
      environment,
      runId,
    });
    if (stored !== undefined && stored !== '') {
      this.replay = replayOf(readRun(stored).rows);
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
        ? fixtureFolder(required(this.settings.skillDir, 'EVALS_SKILL_DIR'), vars.fixture)
        : undefined;
    const result = await this.agent.run({
      message: prompt,
      skill: this.config.skill ?? path.basename(required(this.settings.skillDir, 'EVALS_SKILL_DIR')),
      fixture,
      ref: required(this.settings.ref, 'EVALS_REF'),
      traceparent: context.traceparent,
    });
    const failure = runFailure(result);
    const row = { output: result.output, metadata: runMetadata(result) };
    return failure === undefined ? row : { ...row, error: failure };
  }

  private replayed(replay: RegradeReplay, call: Omit<CaseKey, 'provider'>) {
    const stored = replay.next({ ...call, provider: this.label ?? this.id() });
    if (stored === undefined) {
      return { error: 'no stored output for this case in the last run; run without --regrade first' };
    }
    const row = { output: stored.output, metadata: { ...stored.metadata, regradedFrom: this.regradedFrom } };
    return stored.error === undefined ? row : { ...row, error: stored.error };
  }
}
