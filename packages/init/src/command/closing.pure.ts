import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { CALLS_THE_BINARY } from '../plan/verify-command.pure.ts';

const ARCHGATE_PLUGIN = 'Run `npx archgate plugin install` to enable the archgate Claude plugin.';

const BINARY_ON_PATH =
  'The git hooks and npm scripts run `hancrafted` from your PATH. Check it with `command -v hancrafted` ' +
  '(`where hancrafted` on Windows). CI installs the version pinned as hancraftedVersion in hancrafted.config.yaml.';

export function closingNotes(answers: Answers): string[] {
  const notes: string[] = [];
  if (has({ answers }, 'archgate')) notes.push(ARCHGATE_PLUGIN);
  if (CALLS_THE_BINARY.some((id) => has({ answers }, id))) notes.push(BINARY_ON_PATH);
  return notes;
}
