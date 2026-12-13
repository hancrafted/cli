import type { Integration } from '../plan/plan.types.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';

export const verify: Integration = {
  id: 'verify',
  label: 'verify — local CI plans (quick, commit, all, push) run by the hancrafted binary',

  plan() {
    return [
      {
        kind: 'mergePackageJson',
        patch: {
          scripts: {
            verify: verifyCommand('all'),
            'verify:quick': verifyCommand('quick'),
            'verify:commit': verifyCommand('commit'),
            'verify:push': verifyCommand('push'),
          },
        },
      },
    ];
  },
};
