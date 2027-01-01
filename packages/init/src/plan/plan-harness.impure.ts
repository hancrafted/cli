import { join } from 'node:path';

import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';

import { buildPlan } from './build-plan.pure.ts';
import { loadBundle } from './bundle.impure.ts';
import { npmPlaceholdersOf } from './npm-placeholders.pure.ts';
import type { Action, JsonObject, JsonValue, PlanInput } from './plan.types.ts';

type PlanRequest = Omit<PlanInput, 'bundle' | 'npmPlaceholders'>;

const skipped = (name: string): boolean => name.startsWith('.') || name === 'node_modules';

function holdsJavaScript(fs: Fs, folder: AbsolutePath): boolean {
  return (fs.list(folder) ?? []).some((entry) => {
    if (skipped(entry.name)) return false;
    if (entry.kind === 'directory') return holdsJavaScript(fs, join(folder, entry.name) as AbsolutePath);
    return entry.kind === 'file' && entry.name.endsWith('.js');
  });
}

function manifestOf(fs: Fs, cwd: AbsolutePath): JsonObject {
  const read = fs.read(join(cwd, 'package.json') as AbsolutePath);
  if (read.kind !== 'text') return {};
  try {
    const parsed = JSON.parse(read.text) as JsonValue;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function planHarness(ports: Pick<Ports, 'assets' | 'fs'>, cwd: AbsolutePath, request: PlanRequest): Action[] {
  const bundle = loadBundle(ports, cwd, {
    chosenPacks: request.answers.archgate?.packs ?? [],
    packSource: request.facts.packSource,
  });
  const npmPlaceholders = npmPlaceholdersOf(manifestOf(ports.fs, cwd), holdsJavaScript(ports.fs, cwd));
  return buildPlan({ ...request, bundle, npmPlaceholders });
}
