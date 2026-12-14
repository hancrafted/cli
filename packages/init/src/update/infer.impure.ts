import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { detect } from '../detect/detect.impure.ts';
import type { Session } from '../command/session.types.ts';
import { DEFAULT_HOOKS } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Answers, CleanCodeRuleId, HuskyHook, IntegrationId } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import { missingKeys } from './choices.pure.ts';
import type { Declared, Inference, Settled } from './choices.types.ts';
import { observeParts } from './observe.impure.ts';
import type { Part } from './part.types.ts';
import { partsOf } from './parts.pure.ts';

const HOOK_MARKER = 'harness:begin';

const at = (cwd: AbsolutePath, path: string): AbsolutePath => join(cwd, path) as AbsolutePath;

function textOf(fs: Fs, cwd: AbsolutePath, path: string): string | undefined {
  const read = fs.read(at(cwd, path));
  return read.kind === 'text' ? read.text : undefined;
}

function rulesIn(text: string | undefined): CleanCodeRuleId[] {
  if (text === undefined) return ALL_CLEAN_CODE_RULES;
  try {
    const { rules } = JSON.parse(text) as { rules?: Record<string, unknown> };
    return ALL_CLEAN_CODE_RULES.filter((rule) => rules !== undefined && Object.hasOwn(rules, rule));
  } catch {
    return ALL_CLEAN_CODE_RULES;
  }
}

function hooksIn(fs: Fs, cwd: AbsolutePath): HuskyHook[] {
  const found = DEFAULT_HOOKS.filter((hook) => textOf(fs, cwd, `.husky/${hook}`)?.includes(HOOK_MARKER) === true);
  return found.length > 0 ? found : DEFAULT_HOOKS;
}

const withoutSkills = (parts: readonly Part[]): Part[] => parts.filter(({ locator }) => locator.kind !== 'skill');

const owned = (parts: readonly Part[]): Part[] => withoutSkills(parts).filter(({ policy }) => policy !== 'union');

async function integrationsIn(declared: Declared, { ports, cwd, version }: Session): Promise<IntegrationId[]> {
  const facts = { ...(await detect(ports, cwd)), existing: [] };
  const plan = (integrations: IntegrationId[]): Part[] => {
    const answers: Answers = {
      integrations,
      archgate: { packs: declared.adrPacks },
      oxlint: { rules: ALL_CLEAN_CODE_RULES },
      husky: { hooks: DEFAULT_HOOKS },
    };
    return owned(partsOf(planHarness(ports, cwd, { answers, facts, version }), version));
  };
  const baseline = new Set(plan([]).map(({ key }) => key));
  const ids = registry.map(({ id }) => id);
  const own = new Map(ids.map((id) => [id, plan([id]).filter(({ key }) => !baseline.has(key))]));
  const owners = new Map<string, number>();
  for (const parts of own.values()) for (const { key } of parts) owners.set(key, (owners.get(key) ?? 0) + 1);
  return ids.filter((id) => {
    const distinct = (own.get(id) ?? []).filter(({ key }) => owners.get(key) === 1);
    const { currents } = observeParts(distinct, ports.fs, cwd);
    return [...currents.values()].some((current) => current !== undefined);
  });
}

export async function inferChoices(declared: Declared, session: Session): Promise<Inference> {
  const { ports, cwd } = session;
  const settled: Settled = {
    adrPacks: declared.adrPacks,
    integrations: declared.integrations ?? (await integrationsIn(declared, session)),
    oxlintRules: declared.oxlintRules ?? rulesIn(textOf(ports.fs, cwd, '.oxlintrc.json')),
    huskyHooks: declared.huskyHooks ?? hooksIn(ports.fs, cwd),
  };
  const lines = missingKeys(declared).map((key) => `inferred ${key}: ${settled[key as keyof Settled].join(', ')}`);
  return { settled, lines };
}
