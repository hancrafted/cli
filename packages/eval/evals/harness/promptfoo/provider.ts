import path from 'node:path';
import { claudeAgent } from '../adapters/claude.ts';
import { copilotAgent } from '../adapters/copilot.ts';
import { fakeAgent } from '../adapters/fake.ts';
import type { AgentOptions } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import { fixtureFolder, runFailure, runMetadata } from '../metadata.pure.ts';
import type { Agent } from '../ports.ts';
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
}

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

  constructor(options: ProviderOptions = {}) {
    this.config = parseProviderConfig(options.config);
    this.agent = FACTORIES[this.config.agent]({
      repoRoot: requiredEnvironment('EVALS_REPO_ROOT'),
      binary: binaryFor(this.config.agent, process.env),
      model: this.config.model,
    });
  }

  id(): string {
    return `agent:${this.config.agent}`;
  }

  async callApi(prompt: string, context: CallContext = {}) {
    const vars = isRecord(context.vars) ? context.vars : {};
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
}
