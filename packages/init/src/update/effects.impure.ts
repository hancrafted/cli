import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { commandStep, installStep } from '../apply/apply-commands.impure.ts';
import { ensureLabels } from '../apply/labels.impure.ts';
import type { ApplyContext } from '../apply/session.types.ts';
import { INSTALL_COMMAND } from '../integrations/skills.pure.ts';
import type { Label } from '../plan/plan.types.ts';
import type { Effect, Ran } from './effects.types.ts';
import { folderPath, SKILLS_FOLDER } from './skill-folder.pure.ts';

const AGENT_LINKS = '.claude/skills';

function prune({ ports, cwd }: ApplyContext, name: string): void {
  ports.fs.remove(join(cwd, folderPath(name)) as AbsolutePath);
  const link = join(cwd, AGENT_LINKS, name) as AbsolutePath;
  if (ports.fs.kindOf(link, false) === 'symlink') ports.fs.remove(link);
}

async function runEffect(effect: Effect, context: ApplyContext, labels: readonly Label[]): Promise<Ran> {
  if (effect.kind === 'prune') {
    for (const name of effect.names) prune(context, name);
  } else if (effect.kind === 'npm') {
    await installStep([{ kind: 'installDeps', dev: [...effect.specs] }], context);
  } else if (effect.kind === 'skills') {
    await commandStep(
      [
        { kind: 'runCommand', ...INSTALL_COMMAND },
        { kind: 'normalizeLineEndings', dir: SKILLS_FOLDER },
      ],
      context,
    );
  } else {
    const notices = await ensureLabels(labels, context);
    return { notices, labelsCreated: notices.length === 0 };
  }
  return { notices: [] };
}

export async function runEffects(
  effects: readonly Effect[],
  { context, labels }: { context: ApplyContext; labels: readonly Label[] },
): Promise<Ran> {
  let ran: Ran = { notices: [] };
  for (const effect of effects) {
    const next = await runEffect(effect, context, labels);
    ran = { ...ran, ...next, notices: [...ran.notices, ...next.notices] };
  }
  return ran;
}
