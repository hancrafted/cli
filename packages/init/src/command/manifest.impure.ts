import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Action } from '../plan/plan.types.ts';
import { digester } from '../update/digest.pure.ts';
import { initialManifest } from '../update/initial.pure.ts';
import { serializeManifest } from '../update/manifest.pure.ts';
import { partsOf } from '../update/parts.pure.ts';
import type { Session } from './session.types.ts';

const MANIFEST_FOLDER = '.hancrafted';

const MANIFEST_FILE = `${MANIFEST_FOLDER}/manifest.json`;

export function writeManifest(actions: readonly Action[], { ports, cwd, version }: Session): void {
  const manifest = initialManifest({ parts: partsOf(actions, version), writer: version, digest: digester(ports.hash) });
  ports.fs.makeDirectory(join(cwd, MANIFEST_FOLDER) as AbsolutePath, false);
  ports.fs.write(join(cwd, MANIFEST_FILE) as AbsolutePath, serializeManifest(manifest));
}
