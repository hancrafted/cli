import type { IsolatedAgentName } from '@hancrafted/kernel';
import type { AccessDescription } from './isolation.types.ts';

export const AGENT_ACCESS: Readonly<Record<Exclude<IsolatedAgentName, 'fake'>, AccessDescription>> = {
  claude: {
    hosts: ['api.anthropic.com'],
    signInHosts: [],
  },
  copilot: {
    hosts: ['api.individual.githubcopilot.com', 'api.business.githubcopilot.com', 'api.enterprise.githubcopilot.com'],
    signInHosts: ['api.github.com'],
  },
};
