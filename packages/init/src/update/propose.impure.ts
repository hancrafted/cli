import type { Session } from '../command/session.types.ts';
import { detect } from '../detect/detect.impure.ts';
import type { UpdateArgs } from './args.types.ts';
import { digester } from './digest.pure.ts';
import { effectsOf } from './effects.pure.ts';
import { labelsDigest } from './labels.pure.ts';
import { pathOf } from './locator.pure.ts';
import { serializeManifest } from './manifest.pure.ts';
import { nextManifest } from './next-manifest.pure.ts';
import { observeParts } from './observe.impure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Part } from './part.types.ts';
import type { Proposal, TreeAfter } from './proposal.types.ts';
import { reconcile, refreshedSkills } from './reconcile.pure.ts';
import { baseOf, retiredOf, setupOf, shippedOf } from './setup.impure.ts';
import { skillTrees } from './trees.impure.ts';
import { UpdateStop } from './update-stop.pure.ts';

type UpdateRun = Extract<UpdateArgs, { kind: 'update' }>;

function warnUnshipped(args: UpdateRun, parts: readonly Part[], session: Session): void {
  if (args.force.kind !== 'named') return;
  const shipped = new Set<string>(parts.map(({ locator }) => pathOf(locator)));
  for (const path of args.force.paths.filter((named) => !shipped.has(named))) {
    session.io.err(`update: warning: --force names ${path}, which update does not ship\n`);
  }
}

function checkKept(keep: readonly string[], parts: readonly Part[]): void {
  const keepable = new Set<string>(
    parts.filter(({ policy }) => policy === 'tool').map(({ locator }) => pathOf(locator)),
  );
  const unknown = keep.filter((path) => !keepable.has(path));
  if (unknown.length > 0) {
    throw new UpdateStop(2, `update: --keep names ${unknown.join(', ')}, which is not a tool-owned path`);
  }
}

const skillNamesOf = (parts: readonly Part[]): string[] =>
  parts.flatMap(({ locator }) => (locator.kind === 'skill' ? [locator.name] : []));

export async function propose(args: UpdateRun, session: Session): Promise<Proposal> {
  const { ports, cwd, version } = session;
  const setup = await setupOf(session);
  const { parts: shipped, labels } = shippedOf(setup, await detect(ports, cwd), session);
  const { manifest, lines } = await baseOf(shipped, session);
  const parts = nestParts([...shipped, ...retiredOf(manifest, shipped)]);
  checkKept(args.keep, parts);
  warnUnshipped(args, parts, session);
  const { currents, textOf } = observeParts(parts, ports.fs, cwd);
  const digest = digester(ports.hash);
  const trees = skillTrees({ fs: ports.fs, cwd }, skillNamesOf(parts), digest);
  const { force, keep } = args;
  const entries = reconcile({ parts, currents, manifest, force, keep, digest, trees, rewrite: setup.rewrite });
  const wanted = labelsDigest(labels, digest);
  const effects = effectsOf({ entries, trees, labelsDue: wanted !== undefined && wanted !== manifest.labels });
  const manifestWith = (after: TreeAfter | undefined): string =>
    serializeManifest(nextManifest(entries, manifest, { writer: version, labels: wanted, trees: after }));
  const manifestText = manifestWith(undefined);
  return {
    entries,
    effects,
    labels,
    refreshed: refreshedSkills(entries, trees),
    manifestText,
    manifestChanged: manifestText !== serializeManifest(manifest) || lines.length > 0,
    manifestWith,
    notes: [...setup.lines, ...lines],
    textOf,
  };
}
