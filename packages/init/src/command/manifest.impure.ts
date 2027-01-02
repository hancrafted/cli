import { dirname, join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import type { Action } from '../plan/plan.types.ts';
import { digester } from '../update/digest.pure.ts';
import { withEarlier } from '../update/earlier.pure.ts';
import { initialManifest } from '../update/initial.pure.ts';
import { labelsDigest, labelsRecord } from '../update/labels.pure.ts';
import { MANIFEST_PATH, serializeManifest } from '../update/manifest.pure.ts';
import type { Manifest } from '../update/manifest.types.ts';
import { partsOf } from '../update/parts.pure.ts';
import type { Session } from './session.types.ts';

export function writeManifest(
  actions: readonly Action[],
  { ports, cwd, version }: Session,
  { labelsCreated, left }: { labelsCreated: boolean; left: Manifest['parts'] },
): void {
  const digest = digester(ports.hash);
  const labels = actions.flatMap((action) => (action.kind === 'ensureLabels' ? action.labels : []));
  const manifest = initialManifest({
    parts: partsOf(actions, version),
    writer: version,
    digest,
    labels: labelsRecord(labelsDigest(labels, digest), labelsCreated),
  });
  ports.fs.makeDirectory(join(cwd, dirname(MANIFEST_PATH)) as AbsolutePath, false);
  ports.fs.write(join(cwd, MANIFEST_PATH) as AbsolutePath, serializeManifest(withEarlier(manifest, left)));
}
