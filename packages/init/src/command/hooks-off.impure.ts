import { hooksPathAt } from '../detect/detect.impure.ts';
import type { Facts } from '../detect/facts.types.ts';
import { huskyFolder } from '../integrations/husky.pure.ts';
import type { Answers } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import type { Session } from './session.types.ts';

const hooksOffWarning = (folder: string): string =>
  `git does not run the hooks in ${huskyFolder(folder)}, so commits and pushes are not checked: husky ran, but core.hooksPath is not ${huskyFolder(folder)}/_. ` +
  'Run `npm run prepare`, and fix what it prints.';

interface Installed {
  readonly answers: Answers;
  readonly facts: Pick<Facts, 'gitFolder'>;
}

export async function hooksOffWarnings({ answers, facts }: Installed, { ports, cwd }: Session): Promise<string[]> {
  if (!has({ answers }, 'husky') || ports.machine.variables.HUSKY === '0') return [];
  const hooksPath = await hooksPathAt(ports, cwd);
  return hooksPath?.target.kind === 'husky' ? [] : [hooksOffWarning(facts.gitFolder)];
}
