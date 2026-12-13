import type { Integration } from '../plan/plan.types.ts';
import { SETTINGS_FILE, settingsPatch } from './claude-settings-template.pure.ts';

export const claudeSettings: Integration = {
  id: 'claude-settings',
  label: 'claude settings — archgate agent and plugin, unattended allowlist, .env read deny',

  plan() {
    return [{ kind: 'mergeJson', path: SETTINGS_FILE, patch: settingsPatch() }];
  },
};
