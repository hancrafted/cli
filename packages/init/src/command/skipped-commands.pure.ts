import { INSTALL_COMMAND } from '../integrations/skills.pure.ts';
import { ofKind } from '../plan/of-kind.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { installSpec, isDevDependency } from '../update/devdeps.pure.ts';
import type { Effect } from '../update/effects.types.ts';
import { prepareScriptMissing } from '../update/prepare.pure.ts';
import type { Entry } from '../update/reconcile.types.ts';

const PLAIN_WORD = /^[\w@%+=:,./~-]+$/;

const quoted = (word: string): string => (PLAIN_WORD.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`);

const isSkillsInstall = ({ command, args }: { command: string; args: readonly string[] }): boolean =>
  command === INSTALL_COMMAND.command && args.join(' ') === INSTALL_COMMAND.args.join(' ');

function devDependenciesLeftOut(entries: readonly Entry[]): string[] {
  return entries
    .filter(({ part, decision, current }) => isDevDependency(part) && decision.do === 'leave' && current === undefined)
    .filter(({ part }) => 'text' in part.shipped)
    .map(({ part }) => installSpec(part));
}

const isPrepare = ({ command, args }: { command: string; args: readonly string[] }): boolean =>
  command === 'npm' && args.join(' ') === 'run prepare';

interface Skipping {
  readonly entries: readonly Entry[];
  readonly effects: readonly Effect[];
}

export function skippedCommands(actions: readonly Action[], { entries, effects }: Skipping): string[] {
  const prepareOff = effects.some(({ kind }) => kind === 'prepare') || prepareScriptMissing(entries);
  const commands = ofKind([...actions], 'runCommand')
    .filter((action) => !isSkillsInstall(action) && !(prepareOff && isPrepare(action)))
    .map(({ command, args }) => [command, ...args].map(quoted).join(' '));
  const specs = devDependenciesLeftOut(entries);
  return [...commands, ...(specs.length > 0 ? [`npm install --save-dev ${specs.join(' ')}`] : [])];
}
