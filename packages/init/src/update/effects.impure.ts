import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { commandStep, installStep } from '../apply/apply-commands.impure.ts';
import { ensureLabels } from '../apply/labels.impure.ts';
import type { ApplyContext } from '../apply/session.types.ts';
import { INSTALL_COMMAND } from '../integrations/skills.pure.ts';
import type { Label } from '../plan/plan.types.ts';
import type { Effect } from './effects.types.ts';
import { SKILLS_FOLDER } from './tree.pure.ts';

export async function runEffects(
  effects: readonly Effect[],
  { context, labels }: { context: ApplyContext; labels: readonly Label[] },
): Promise<string[]> {
  const notices: string[] = [];
  for (const effect of effects) {
    if (effect.kind === 'prune') {
      for (const name of effect.names) context.ports.fs.remove(join(context.cwd, SKILLS_FOLDER, name) as AbsolutePath);
    } else if (effect.kind === 'npm') {
      await installStep([{ kind: 'installDeps', dev: [...effect.specs] }], context);
    } else if (effect.kind === 'skills') {
      await commandStep(
        [
          {
            kind: 'runCommand',
            ...INSTALL_COMMAND,
            args: [...INSTALL_COMMAND.args, ...(effect.force ? ['--force'] : [])],
          },
          { kind: 'normalizeLineEndings', dir: SKILLS_FOLDER },
        ],
        context,
      );
    } else {
      notices.push(...(await ensureLabels(labels, context)));
    }
  }
  return notices;
}
