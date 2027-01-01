import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';

import { canonical } from '../canonical.pure.ts';
import { digester } from '../digest.pure.ts';
import { partKey } from '../locator.pure.ts';
import { parseManifest, serializeManifest } from '../manifest.pure.ts';
import type { Locator } from '../part.types.ts';
import { read, write } from './project-files.impure.ts';
import { CURRENT_ASSETS } from './shipped-assets.impure.ts';
import { VERSION } from './update-run.impure.ts';

interface PackageJson {
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
}

export function recordAs(cwd: string, locator: Locator, text: string | undefined): void {
  const path = join(cwd, '.hancrafted/manifest.json');
  const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
  const digest = digester(nodePorts(CURRENT_ASSETS).hash);
  const key = partKey(locator);
  const rest = Object.fromEntries(Object.entries(manifest.parts).filter(([name]) => name !== key));
  const entry =
    text === undefined ? {} : { [key]: { policy: 'tool' as const, digest: digest(canonical(locator, text)) } };
  writeFileSync(path, serializeManifest({ ...manifest, parts: { ...rest, ...entry } }));
}

export function editPackage(cwd: string, change: (manifest: PackageJson) => void): void {
  const manifest = JSON.parse(read(cwd, 'package.json')) as PackageJson;
  change(manifest);
  write(cwd, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
}

export function rewriteManifest(
  cwd: string,
  change: (parts: Record<string, unknown>) => void,
  dropLabels = false,
): void {
  const path = join(cwd, '.hancrafted/manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as { parts: Record<string, unknown>; labels?: unknown };
  change(manifest.parts);
  if (dropLabels) delete manifest.labels;
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

export const digestOf = (text: string): string => digester(nodePorts(CURRENT_ASSETS).hash)(text);

export const manifestOf = (folder: string) => parseManifest(read(folder, '.hancrafted/manifest.json'), VERSION);

export function recordIn(folder: string, key: string): unknown {
  const parts: Record<string, unknown> = manifestOf(folder).parts;
  return parts[key];
}
