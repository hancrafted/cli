import type { Checked, ConfigKey, ConfigSection, ShapeChecks } from '@hancrafted/kernel';

import { ALL_CLEAN_CODE_RULES } from '../integrations/oxlint.pure.ts';
import { commandProblem, pathProblem } from '../plan/ci-binary.pure.ts';
import type { CiBinary } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import type { InitSettings } from './init-config.types.ts';

const KEYS = ['integrations', 'lintRules', 'ciBinary'];

const invalid = <Value>(value: Value, key: ConfigKey, wayOut: string): Checked<Value> => ({
  value,
  faults: [{ code: 'CONFIG_INVALID_VALUE', key, wayOut }],
});

function checkChoices<Option extends string>(
  { value, key }: { readonly value: unknown; readonly key: ConfigKey },
  options: readonly Option[],
  shape: ShapeChecks,
): Checked<readonly Option[] | undefined> {
  if (value === undefined) return { value, faults: [] };
  const [first, ...others] = options;
  return shape.list(value, key, (item, at) => shape.choice(item, at, [first, ...others]));
}

function checkText(
  { value, key }: { readonly value: unknown; readonly key: ConfigKey },
  problemOf: (text: string) => string | undefined,
  shape: ShapeChecks,
): Checked<string> {
  const text = shape.text(value, key);
  const problem = text.faults.length === 0 ? problemOf(text.value) : undefined;
  return problem === undefined ? text : invalid('', key, problem);
}

function checkCiBinary(raw: unknown, shape: ShapeChecks): Checked<CiBinary | undefined> {
  if (raw === undefined) return { value: raw, faults: [] };
  const key = ['ciBinary'];
  const binary = shape.record(raw, key, ['command', 'path']);
  if (binary.faults.length > 0) return { value: undefined, faults: binary.faults };
  const command = checkText({ value: binary.value.command, key: [...key, 'command'] }, commandProblem, shape);
  const path = checkText({ value: binary.value.path, key: [...key, 'path'] }, pathProblem, shape);
  return { value: { command: command.value, path: path.value }, faults: [...command.faults, ...path.faults] };
}

export const INIT_SECTION: ConfigSection<'init', InitSettings> = {
  name: 'init',
  defaults: {},
  check: (merged, shape) => {
    const init = shape.record(merged, [], KEYS);
    const ids = registry.map(({ id }) => id);
    const integrations = checkChoices({ value: init.value.integrations, key: ['integrations'] }, ids, shape);
    const lintRules = checkChoices({ value: init.value.lintRules, key: ['lintRules'] }, ALL_CLEAN_CODE_RULES, shape);
    const ciBinary = checkCiBinary(init.value.ciBinary, shape);
    return {
      value: { integrations: integrations.value, lintRules: lintRules.value, ciBinary: ciBinary.value },
      faults: [init, integrations, lintRules, ciBinary].flatMap(({ faults }) => faults),
    };
  },
};
