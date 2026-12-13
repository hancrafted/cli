import type { Integration, JsonObject, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';

const ALLOW: string[] = [
  'Bash(npm run verify*)',
  'Bash(git worktree *)',
  'Bash(gh issue view*)',
  'Bash(gh issue list*)',
  'Bash(gh issue create*)',
  'Bash(gh issue edit*)',
  'Bash(gh issue comment*)',
  'Bash(gh pr view*)',
  'Bash(gh pr list*)',
  'Bash(gh pr create*)',
  'Bash(gh pr checks*)',
  'Bash(gh pr diff*)',
  'Bash(gh label list*)',
  'Bash(gh run view*)',
  'Bash(gh run list*)',
  'Bash(node .agents/skills/drive/scripts/*)',
  'Bash(hancrafted verify*)',
];

const ARCHGATE_ALLOW: string[] = [
  'Skill(archgate:architect)',
  'Skill(archgate:quality-manager)',
  'Skill(archgate:adr-author)',
];

const DENY: string[] = [
  'Read(./.env)',
  'Read(./.env.*)',
  'Read(**/.env)',
  'Read(**/.env.*)',
  'Bash(cat .env*)',
  'Bash(grep * .env*)',
];

const ARCHGATE_AGENT: JsonObject = { agent: 'archgate:developer' };

const ARCHGATE_PLUGIN: JsonObject = {
  extraKnownMarketplaces: {
    archgate: { source: { source: 'git', url: 'https://plugins.archgate.dev/archgate.git' } },
  },
  enabledPlugins: { 'archgate@archgate': true },
};

function settingsPatch(archgate: boolean): JsonObject {
  return {
    ...(archgate ? ARCHGATE_AGENT : {}),
    autoMemoryEnabled: false,
    ...(archgate ? ARCHGATE_PLUGIN : {}),
    permissions: { allow: [...ALLOW, ...(archgate ? ARCHGATE_ALLOW : [])], deny: DENY },
  };
}

export const claudeSettings: Integration = {
  id: 'claude-settings',
  label: 'claude settings — archgate agent and plugin, unattended allowlist, .env read deny',

  plan(input: PlanInput) {
    return [{ kind: 'mergeJson', path: '.claude/settings.json', patch: settingsPatch(has(input, 'archgate')) }];
  },
};
