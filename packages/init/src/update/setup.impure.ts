import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { readText } from '../apply/file-access.impure.ts';
import { messageOf } from '../command/failure.impure.ts';
import type { Session } from '../command/session.types.ts';
import { writtenChoices } from '../config/config-choices.pure.ts';
import type { InitConfig } from '../config/init-config.types.ts';
import type { Facts } from '../detect/facts.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import { answersOf } from './choices.pure.ts';
import { inferChoices } from './infer.impure.ts';
import { MANIFEST_PATH, parseEarlierParts, parseManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Part } from './part.types.ts';
import { handedOffKeys, partsOf } from './parts.pure.ts';
import type { CommandName } from './report.types.ts';
import { retiredParts } from './retired.pure.ts';
import type { Base, Setup, ShippedPlan } from './setup.types.ts';
import { UpdateStop } from './update-stop.pure.ts';

const NOT_INITIALISED =
  'update: hancrafted.config.yaml is missing, so this is not a repo made by hancrafted init. Run `hancrafted init` first.';

export function recordedManifest({ ports, cwd, version }: Session): Manifest | undefined {
  try {
    const text = readText(ports.fs, join(cwd, MANIFEST_PATH) as AbsolutePath);
    return text === undefined ? undefined : parseManifest(text, version);
  } catch (error) {
    throw new UpdateStop(`update: ${messageOf(error)}`);
  }
}

export function earlierParts({ ports, cwd, version }: Session): Manifest['parts'] {
  const text = readText(ports.fs, join(cwd, MANIFEST_PATH) as AbsolutePath);
  try {
    return text === undefined ? {} : parseEarlierParts(text, version);
  } catch (error) {
    throw new UpdateStop(`init: ${messageOf(error)}`);
  }
}

export async function setupOf(session: Session): Promise<Setup> {
  if (session.config.text === undefined) throw new UpdateStop(NOT_INITIALISED);
  const { settled, lines } = await inferChoices(session);
  return { answers: answersOf(settled), lines };
}

const withoutInstalledTypescript = (facts: Facts): Facts => ({ ...facts, typescriptMajor: undefined });

function withoutEmptyChoices(parts: readonly Part[], config: InitConfig): Part[] {
  const written = writtenChoices(config);
  return parts.filter(
    ({ locator, shipped }) =>
      config.text === undefined ||
      locator.kind !== 'yaml' ||
      written.has(locator.pointer) ||
      !('text' in shipped && shipped.text === '{}'),
  );
}

export function shippedOf(
  { answers }: Pick<Setup, 'answers'>,
  facts: Facts,
  { ports, cwd, version, config }: Session,
): ShippedPlan {
  const actions = planHarness(ports, cwd, { answers, facts: withoutInstalledTypescript(facts), version });
  return {
    parts: withoutEmptyChoices(partsOf(actions, version), config),
    actions,
    labels: actions.flatMap((action) => (action.kind === 'ensureLabels' ? action.labels : [])),
    handedOff: handedOffKeys(actions),
  };
}

const NOT_RECORDED = `update: ${MANIFEST_PATH} is missing, so update cannot tell its own text from yours. Run \`hancrafted update --adopt\` first: it compares each part and writes nothing.`;

export function recordedBase(recorded: Manifest | undefined): Base {
  if (recorded === undefined) throw new UpdateStop(NOT_RECORDED);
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
    throw new UpdateStop(`update: ${messageOf(error)}`);
  }
}
