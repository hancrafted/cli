import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { Label } from '../plan/plan.types.ts';
import { labelFollowUps, missingLabels } from './labels.pure.ts';

export interface LabelTracker {
  listLabels(cwd: AbsolutePath): Promise<string[] | undefined>;
  createLabel(cwd: AbsolutePath, label: Label): Promise<void>;
}

export interface LabelTarget {
  cwd: AbsolutePath;
  dryRun: boolean;
  tracker?: LabelTracker;
  log: (message: string) => void;
}

export async function ensureLabels(wanted: readonly Label[], target: LabelTarget): Promise<string[]> {
  const { cwd, tracker, log } = target;
  if (wanted.length === 0) return [];
  log(`labels ensure ${wanted.map((label) => label.name).join(', ')}`);
  if (target.dryRun) return [];
  const existing = tracker ? await tracker.listLabels(cwd) : undefined;
  if (!tracker || !existing) return labelFollowUps(wanted);
  const failed: Label[] = [];
  for (const label of missingLabels(wanted, existing)) {
    log(`label  create ${label.name}`);
    await tracker.createLabel(cwd, label).catch(() => failed.push(label));
  }
  return labelFollowUps(failed);
}

type GhPorts = Pick<Ports, 'proc' | 'machine'>;

export function ghTracker({ proc, machine }: GhPorts): LabelTracker {
  const gh = (cwd: AbsolutePath, args: string[]) =>
    proc.run({ command: 'gh', args, cwd, environment: machine.baseEnvironment(), output: 'capture' });
  return {
    async listLabels(cwd) {
      const result = await gh(cwd, ['label', 'list', '--limit', '1000', '--json', 'name', '--jq', '.[].name']).catch(
        () => undefined,
      );
      if (result === undefined || result.code !== 0) return undefined;
      return result.stdout.split(/\r?\n/).filter(Boolean);
    },
    async createLabel(cwd, label) {
      const args = ['label', 'create', label.name, '--color', label.color, '--description', label.description];
      const result = await gh(cwd, args);
      if (result.code !== 0) throw new Error(`gh label create ${label.name} failed: ${result.stderr}`);
    },
  };
}
