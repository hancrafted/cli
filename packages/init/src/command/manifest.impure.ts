import { dirname, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Action } from '../plan/plan.types.ts';
import { digester } from '../update/digest.pure.ts';
import { initialManifest } from '../update/initial.pure.ts';
import { MANIFEST_PATH, serializeManifest } from '../update/manifest.pure.ts';
import { labelsDigest } from '../update/labels.pure.ts';
import { partsOf } from '../update/parts.pure.ts';
import { skillTrees } from '../update/trees.impure.ts';
import type { Session } from './session.types.ts';

export function writeManifest(actions: readonly Action[], { ports, cwd, version }: Session): void {
  const digest = digester(ports.hash);
  const parts = partsOf(actions, version);
  const names = parts.flatMap(({ locator }) => (locator.kind === 'skill' ? [locator.name] : []));
  const labels = actions.flatMap((action) => (action.kind === 'ensureLabels' ? action.labels : []));
  const manifest = initialManifest({
    parts,
    writer: version,
    digest,
    trees: skillTrees({ fs: ports.fs, cwd }, names, digest),
    labels: labelsDigest(labels, digest),
  });
  ports.fs.makeDirectory(join(cwd, dirname(MANIFEST_PATH)) as AbsolutePath, false);
  ports.fs.write(join(cwd, MANIFEST_PATH) as AbsolutePath, serializeManifest(manifest));
}
