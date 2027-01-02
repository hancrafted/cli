import { basename, isAbsolute, join } from 'node:path';

import { observe, planPacks, planSync } from '@hancrafted/adr/contract';
import type { AbsolutePath, Proc, Outcome } from '@hancrafted/kernel';

import { apply } from '../apply/apply.impure.ts';
import type { Session } from '../command/session.types.ts';
import { detect } from '../detect/detect.impure.ts';
import type { Facts } from '../detect/facts.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Answers } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import { parseRenderArgs, RENDER_USAGE } from './args.pure.ts';
import { renderReport } from './report.pure.ts';
import type { RenderReport } from './report.types.ts';

const recordOnly = (proc: Proc): Proc => ({
  ...proc,
  run: async () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0 }),
});

function retiredAdrs({ ports, cwd }: Session, packs: readonly string[]): string[] {
  const { desired } = planPacks(ports.assets, packs);
  const { changes } = planSync(desired, observe(ports.fs, cwd, desired));
  return changes.flatMap((change) => (change.kind === 'delete' ? [basename(change.path)] : [])).sort();
}

function summary(report: RenderReport, out: string): string {
  return [
    `Rendered the greenfield harness ${report.harnessVersion} into ${join(out, 'target')}`,
    `Report: ${join(out, 'report.json')} (${report.files.length} files, ${report.devDependencies.length} dev dependencies, ${report.commands.length} commands)`,
    ...report.existing.map((finding) => `  existing: ${finding.where} (${finding.what})`),
    ...report.retiredAdrs.map((file) => `  retired ADR: .archgate/adrs/${file}`),
  ].join('\n');
}

async function render(out: AbsolutePath, packs: string[], session: Session): Promise<RenderReport> {
  const { ports, cwd, version } = session;
  const facts: Facts = { ...(await detect(ports, cwd, session.config)), gitFolder: '', packSource: 'binary' };
  const target = join(out, 'target') as AbsolutePath;
  ports.fs.makeDirectory(target, false);
  const answers: Answers = { integrations: registry.map((integration) => integration.id), archgate: { packs } };
  const actions = planHarness(ports, target, { answers, facts: { ...facts, existing: [] }, version });
  await apply(actions, {
    ports: { ...ports, proc: recordOnly(ports.proc) },
    cwd: target,
    defaultBranch: facts.defaultBranch,
    interrupted: () => false,
    log: () => undefined,
  });
  return renderReport({ harnessVersion: version, packs, facts, actions, retiredAdrs: retiredAdrs(session, packs) });
}

function refusal(args: readonly string[], session: Session): { out: AbsolutePath; packs: string[] } | string {
  const { ports, cwd } = session;
  const parsed = parseRenderArgs(args);
  if (!parsed) return `${RENDER_USAGE}\n`;
  const out = (isAbsolute(parsed.out) ? parsed.out : join(cwd, parsed.out)) as AbsolutePath;
  if ((ports.fs.list(out)?.length ?? 0) > 0) return `${out} is not empty. Pass a new or empty folder.\n`;
  return { out, packs: parsed.packs };
}

export async function renderCommand(args: readonly string[], session: Session): Promise<Outcome> {
  const { ports, io } = session;
  const checked = refusal(args, session);
  if (typeof checked === 'string') {
    io.err(checked);
    return 'invalidCall';
  }
  try {
    const report = await render(checked.out, checked.packs, session);
    ports.fs.write(join(checked.out, 'report.json') as AbsolutePath, `${JSON.stringify(report, null, 2)}\n`);
    io.out(`${summary(report, checked.out)}\n`);
    return 'succeeded';
  } catch (error) {
    if (error instanceof UpdateStop) {
      io.err(`${error.message}\n`);
      return 'invalidCall';
    }
    io.err(`init: ${error instanceof Error ? error.message : String(error)}\n`);
    return 'environmentFailed';
  }
}
