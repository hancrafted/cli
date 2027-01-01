import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { readText } from '../apply/file-access.impure.ts';
import { messageOf } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import type { Facts } from '../detect/facts.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { answersOf, choicesOf } from './choices.pure.ts';
import { inferChoices } from './infer.impure.ts';
import { MANIFEST_PATH, parseManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import { handedOffKeys, partsOf } from './parts.pure.ts';
import type { CommandName } from './report.types.ts';
import { retiredParts } from './retired.pure.ts';
import type { Base, Setup, ShippedPlan } from './setup.types.ts';
import { UpdateStop } from './update-stop.pure.ts';

const NOT_INITIALISED =
  'update: harness.config.json is missing, so this is not a repo made by hancrafted init. Run `hancrafted init` first.';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

export function recordedManifest({ ports, cwd, version }: Session): Manifest | undefined {
  const text = readText(ports.fs, at(cwd, MANIFEST_PATH));
  if (text === undefined) return undefined;
  try {
    return parseManifest(text, version);
  } catch (error) {
    throw new UpdateStop(2, `update: ${messageOf(error)}`);
  }
}

export async function setupOf(session: Session): Promise<Setup> {
  const { ports, cwd } = session;
  const config = readText(ports.fs, at(cwd, 'harness.config.json'));
  if (config === undefined) throw new UpdateStop(2, NOT_INITIALISED);
  const choices = choicesOf(config);
  if ('problem' in choices) throw new UpdateStop(2, `update: ${choices.problem}`);
  const { settled, lines } = await inferChoices(choices.declared, session);
  return { answers: answersOf(settled), lines };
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

const NOT_RECORDED = `update: ${MANIFEST_PATH} is missing, so update cannot tell its own text from yours. Run \`hancrafted update --adopt\` first: it compares each part and writes nothing.`;

export function recordedBase(recorded: Manifest | undefined): Base {
  if (recorded === undefined) throw new UpdateStop(2, NOT_RECORDED);
  return { manifest: recorded, lines: [] };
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
