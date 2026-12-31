import { withHooksOf } from '../../../acceptance/repository.ts';

const setups = {
  'hooks.sh runs what Claude Code runs when the user sends a message': withHooksOf(
    '.claude/settings.json',
    'UserPromptSubmit',
  ),
};

export const support = { setups };
