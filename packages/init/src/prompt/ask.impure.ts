import { cancel, confirm, isCancel, multiselect, select } from '@clack/prompts';

import { DEFAULT_HOOKS, hookOptions } from '../integrations/husky.pure.ts';
import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import type { Answers, CleanCodeRuleId, HuskyHook } from '../plan/plan.types.ts';
import { deselect } from '../plan/preset.pure.ts';
import { registry } from '../plan/registry.pure.ts';

interface PackChoice {
  id: string;
  label: string;
}

const ABORTED = 'Aborted — nothing was changed.';
const FULL = 'full';
const CUSTOM = 'custom';

class Cancelled extends Error {}

function orCancel<T>(value: T | symbol, message = 'Cancelled.'): T {
  if (isCancel(value)) {
    cancel(message);
    throw new Cancelled(message);
  }
  return value;
}

async function wantsFullPreset(): Promise<boolean> {
  const mode = orCancel(
    await select({
      message: 'Which harness?',
      options: [
        {
          value: FULL,
          label: 'Full harness (recommended)',
          hint: 'every integration, recommended options, no questions',
        },
        { value: CUSTOM, label: 'Choose integrations and options' },
      ],
      initialValue: FULL,
    }),
  );
  return mode === FULL;
}

async function askPacks(optional: readonly PackChoice[]): Promise<string[]> {
  return orCancel(
    await multiselect<string>({
      message: 'archgate: optional ADR packs (space toggles, enter accepts)',
      options: optional.map((pack) => ({ value: pack.id, label: pack.label })),
      initialValues: [],
      required: false,
    }),
  );
}

async function askRules(): Promise<CleanCodeRuleId[]> {
  return orCancel(
    await multiselect<CleanCodeRuleId>({
      message: 'oxlint: clean-code rules (space toggles, enter accepts all)',
      options: ALL_CLEAN_CODE_RULES.map((rule) => ({ value: rule, label: rule })),
      initialValues: ALL_CLEAN_CODE_RULES,
      required: false,
    }),
  );
}

async function askHooks(withVerify: boolean): Promise<HuskyHook[]> {
  return orCancel(
    await multiselect({
      message: 'husky: which git hooks?',
      options: hookOptions(withVerify),
      initialValues: DEFAULT_HOOKS,
      required: false,
    }),
  );
}

async function chooseIntegrations(preset: Answers, optional: readonly PackChoice[]): Promise<Answers> {
  const chosen = orCancel(
    await multiselect({
      message: 'Which harness integrations? (all preselected, space toggles, enter confirms)',
      options: registry.map((integration) => ({ value: integration.id, label: integration.label })),
      initialValues: preset.integrations,
      required: false,
    }),
  );
  const answers = deselect(
    preset,
    preset.integrations.filter((id) => !chosen.includes(id)),
  );
  if (chosen.includes('archgate')) answers.archgate = { packs: await askPacks(optional) };
  if (chosen.includes('oxlint')) answers.oxlint = { rules: await askRules() };
  if (chosen.includes('husky')) answers.husky = { hooks: await askHooks(chosen.includes('verify')) };
  return answers;
}

async function guarded<T>(ask: () => Promise<T>): Promise<T | undefined> {
  try {
    return await ask();
  } catch (error) {
    if (error instanceof Cancelled) return undefined;
    throw error;
  }
}

export function askAnswers(preset: Answers, optional: readonly PackChoice[]): Promise<Answers | undefined> {
  return guarded(async () => ((await wantsFullPreset()) ? preset : chooseIntegrations(preset, optional)));
}

export function askToApply(): Promise<boolean | undefined> {
  return guarded(async () => {
    const approved = orCancel(await confirm({ message: 'Apply this harness to the current project?' }), ABORTED);
    if (!approved) cancel(ABORTED);
    return approved;
  });
}

export function askChoice(
  message: string,
  options: readonly { value: string; label: string }[],
  initialValue: string,
): Promise<string | undefined> {
  return guarded(async () =>
    orCancel(await select<string>({ message, options: [...options], initialValue }), 'Cancelled: nothing was changed.'),
  );
}
