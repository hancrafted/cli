import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { readText } from '../apply/file-access.impure.ts';
import { messageOf } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import type { Facts } from '../detect/facts.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { bootstrapManifest } from './bootstrap.impure.ts';
import { answersOf, choicesOf } from './choices.pure.ts';
import { inferChoices } from './infer.impure.ts';
import { MANIFEST_PATH, parseManifest } from './manifest.pure.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import { migrateChoices, NIGHTLY_FILE } from './migrate.pure.ts';
import type { Part, PartKey } from './part.types.ts';
import { handedOffKeys, partsOf } from './parts.pure.ts';
import type { CommandName } from './report.types.ts';
import { retiredParts } from './retired.pure.ts';
import type { Base, Setup, ShippedPlan } from './setup.types.ts';
import { UpdateStop } from './update-stop.pure.ts';

const NOT_INITIALISED =
  'update: harness.config.json is missing, so this is not a repo made by hancrafted init. Run `hancrafted init` first.';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

const CHOICE_KEY = 'json:harness.config.json#/integrations' as PartKey;

function nightlyWritten({ ports, cwd }: Session, recorded: Manifest | undefined): boolean {
  if (readText(ports.fs, at(cwd, NIGHTLY_FILE)) === undefined) return false;
  if (recorded === undefined) return true;
  return recorded.parts[`file:${NIGHTLY_FILE}` as PartKey]?.policy === 'tool';
}

export function recordedManifest({ ports, cwd, version }: Session): Manifest | undefined {
  const text = readText(ports.fs, at(cwd, MANIFEST_PATH));
  if (text === undefined) return undefined;
  try {
    return parseManifest(text, version);
  } catch (error) {
    throw new UpdateStop(2, `update: ${messageOf(error)}`);
  }
}

export async function setupOf(session: Session, recorded: Manifest | undefined): Promise<Setup> {
  const { ports, cwd } = session;
  const config = readText(ports.fs, at(cwd, 'harness.config.json'));
  if (config === undefined) throw new UpdateStop(2, NOT_INITIALISED);
  const choices = choicesOf(config);
  if ('problem' in choices) throw new UpdateStop(2, `update: ${choices.problem}`);
  const migration = migrateChoices(choices.declared, { nightlyWritten: nightlyWritten(session, recorded) });
  const { settled, lines } = await inferChoices(migration.declared, session);
  const rewrite = migration.lines.length > 0 ? [CHOICE_KEY] : [];
  return { answers: answersOf(settled), lines: [...migration.lines, ...lines], rewrite };
}

const withoutInstalledTypescript = (facts: Facts): Facts => ({ ...facts, typescriptMajor: undefined });

export function shippedOf({ answers }: Setup, facts: Facts, { ports, cwd, version }: Session): ShippedPlan {
  const actions = planHarness(ports, cwd, { answers, facts: withoutInstalledTypescript(facts), version });
  return {
    parts: partsOf(actions, version),
    actions,
    labels: actions.flatMap((action) => (action.kind === 'ensureLabels' ? action.labels : [])),
    handedOff: handedOffKeys(actions),
  };
}

const isUnionRecord = (recorded: Recorded): boolean => recorded.policy === 'union';

async function withUnionBase(manifest: Manifest, shipped: readonly Part[], session: Session): Promise<Manifest> {
  if (Object.values(manifest.parts).some(isUnionRecord)) return manifest;
  const { ports, cwd, version } = session;
  const unions = shipped.filter(({ policy, locator }) => policy === 'union' && locator.kind !== 'skill');
  const { manifest: initial } = await bootstrapManifest(unions, version, { ports, cwd });
  return { ...manifest, parts: { ...initial.parts, ...manifest.parts } };
}

export async function baseOf(
  shipped: readonly Part[],
  recorded: Manifest | undefined,
  session: Session,
): Promise<Base> {
  const { ports, cwd, version } = session;
  if (recorded !== undefined) return { manifest: await withUnionBase(recorded, shipped, session), lines: [] };
  const { manifest, unknown } = await bootstrapManifest(
    shipped.filter(({ locator }) => locator.kind !== 'skill'),
    version,
    { ports, cwd },
  );
  const based = Object.keys(manifest.parts).length;
  return {
    manifest,
    lines: [
      `bootstrap: no ${MANIFEST_PATH}; read the base of ${based} part(s) from git history, ${unknown.length} have none`,
    ],
  };
}

export function adoptedBase({ version }: Session, command: CommandName): Base {
  return {
    manifest: { schema: 1, writer: version, parts: {} },
    lines: [
      command === 'init'
        ? `init: no tool has written this project yet; each part is judged against what ${version} writes`
        : `adopt: no base from git history; each part is judged against what ${version} writes`,
    ],
  };
}

export function retiredOf(manifest: Manifest, shipped: readonly Part[]): Part[] {
  try {
    return retiredParts(manifest, shipped);
  } catch (error) {
    throw new UpdateStop(2, `update: ${messageOf(error)}`);
  }
}
