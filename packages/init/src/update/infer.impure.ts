import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { Session } from '../command/session.types.ts';
import { plansFor, writtenChoices } from '../config/config-choices.pure.ts';
import { detect } from '../detect/detect.impure.ts';
import { DEFAULT_HOOKS } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Answers, HuskyHook, IntegrationId } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import { inferredLines } from './choices.pure.ts';
import type { Inference, Settled } from './choices.types.ts';
import { observeParts } from './observe.impure.ts';
import { rulesIn } from './oxlint-rules.pure.ts';
import type { Part } from './part.types.ts';
import { partsOf } from './parts.pure.ts';

const HOOK_MARKER = 'harness:begin';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function textOf(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const read = fs.read(at(cwd, path));
  return read.kind === 'text' ? read.text : undefined;
}

function installedHooks(fs: Fs, cwd: AbsolutePath): HuskyHook[] {
  const found = DEFAULT_HOOKS.filter((hook) => textOf(fs, cwd, `.husky/${hook}`)?.includes(HOOK_MARKER) === true);
  return found.length > 0 ? found : DEFAULT_HOOKS;
}

const withoutSkills = (parts: readonly Part[]): Part[] => parts.filter(({ locator }) => locator.kind !== 'skill');

const owned = (parts: readonly Part[]): Part[] => withoutSkills(parts).filter(({ policy }) => policy !== 'union');

async function integrationsIn({ ports, cwd, version, config }: Session): Promise<IntegrationId[]> {
  const facts = await detect(ports, cwd, config);
  const plan = (integrations: IntegrationId[]): Part[] => {
    const answers: Answers = {
      integrations,
      archgate: { packs: [...(config.packs ?? [])] },
      oxlint: { rules: ALL_CLEAN_CODE_RULES },
      husky: { hooks: DEFAULT_HOOKS },
    };
    return owned(partsOf(planHarness(ports, cwd, { answers, facts, version }), version));
  };
  const baseline = new Set(plan([]).map(({ key }) => key));
  const ids = registry.map(({ id }) => id);
  return ids.filter((id) => {
    const own = plan([id]).filter(({ key }) => !baseline.has(key));
    const { currents } = observeParts(own, ports.fs, { cwd, choices: writtenChoices(config) });
    return [...currents.values()].some((current) => current !== undefined);
  });
}

export async function inferChoices(session: Session): Promise<Inference> {
  const { ports, cwd, config } = session;
  const { settings, gitHooks, packs = [], suiteFolders } = config;
  const settled: Settled = {
    packs,
    integrations: settings.integrations ?? (await integrationsIn(session)),
    lintRules: settings.lintRules ?? rulesIn(textOf(ports.fs, cwd, '.oxlintrc.json')),
    gitHooks: gitHooks ?? plansFor(installedHooks(ports.fs, cwd)),
    ciBinary: settings.ciBinary,
    suiteFolders,
  };
  return { settled, lines: inferredLines(settled, config) };
}
