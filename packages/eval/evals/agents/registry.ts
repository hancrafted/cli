import type { Agent, Cli } from '../core/types.ts';
import { claudeAgent } from './claude.ts';
import type { AgentOptions } from './cli-agent.ts';
import { copilotAgent } from './copilot.ts';

const FACTORIES: Record<Cli, (options: AgentOptions) => Agent> = {
  claude: claudeAgent,
  copilot: copilotAgent,
};

const BINARY_VARIABLES: Record<Cli, string> = {
  claude: 'EVALS_CLAUDE_BIN',
  copilot: 'EVALS_COPILOT_BIN',
};

export function agentFor(cli: Cli, options: AgentOptions, environment: NodeJS.ProcessEnv = process.env): Agent {
  const binary = options.binary ?? environment[BINARY_VARIABLES[cli]];
  return FACTORIES[cli]({ ...options, binary });
}
