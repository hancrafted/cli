import type { IsolatedAgentName } from '@hancrafted/kernel';
import type { AccessDescription } from './isolation.types.ts';

const SIGN_IN_KEYCHAIN = 'Library/Keychains/login.keychain-db';

export const AGENT_ACCESS: Readonly<Record<Exclude<IsolatedAgentName, 'fake'>, AccessDescription>> = {
  claude: {
    reads: [SIGN_IN_KEYCHAIN],
    hosts: ['api.anthropic.com'],
    signInHosts: [],
  },
  copilot: {
    reads: [SIGN_IN_KEYCHAIN],
    hosts: ['api.individual.githubcopilot.com', 'api.business.githubcopilot.com', 'api.enterprise.githubcopilot.com'],
    signInHosts: ['api.github.com'],
  },
};
