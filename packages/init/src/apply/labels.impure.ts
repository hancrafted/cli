import type { Label } from '../plan/plan.types.ts';
import { labelFollowUps, missingLabels } from './labels.pure.ts';
import type { ApplyContext } from './session.types.ts';

function gh({ ports, cwd }: ApplyContext, args: string[]) {
  const { proc, machine } = ports;
  return proc
    .run({ command: 'gh', args, cwd, environment: machine.baseEnvironment(), output: 'capture' })
    .catch(() => undefined);
}

async function listLabels(context: ApplyContext): Promise<string[] | undefined> {
  const result = await gh(context, ['label', 'list', '--limit', '1000', '--json', 'name', '--jq', '.[].name']);
  return result?.code === 0 ? result.stdout.split(/\r?\n/).filter(Boolean) : undefined;
}

async function createLabel(context: ApplyContext, label: Label): Promise<boolean> {
  const args = ['label', 'create', label.name, '--color', label.color, '--description', label.description];
  return (await gh(context, args))?.code === 0;
}

export async function ensureLabels(wanted: readonly Label[], context: ApplyContext): Promise<string[]> {
  if (wanted.length === 0) return [];
  const existing = await listLabels(context);
  if (existing === undefined) return labelFollowUps(wanted);
  const failed: Label[] = [];
  for (const label of missingLabels(wanted, existing)) {
    context.log(`label  create ${label.name}`);
    if (!(await createLabel(context, label))) failed.push(label);
  }
  return labelFollowUps(failed);
}
